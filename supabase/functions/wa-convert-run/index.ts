// TEMPORÁRIA — operação pontual única: executa o fluxo completo de conversão do token
// da FS diretamente (sem depender de outra função), retorna o relatório no body HTTP.
// aceita tanto GET (para ser invocada por tools de leitura) quanto POST com headers.
// SERÁ REMOVIDA do repositório após a execução.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-wa-app-id, x-wa-app-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const AGENT_CODE = 'fs-fuelling-sustainability'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// AES-256-GCM: key = SHA-256 da string do segredo, iv de 12 bytes no início do payload
async function getKey(): Promise<CryptoKey> {
  const secret = Deno.env.get('CREDENTIALS_ENCRYPTION_KEY')
  if (!secret) throw new Error('CREDENTIALS_ENCRYPTION_KEY ausente')
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

async function decrypt(ciphertextB64: string): Promise<string> {
  const key = await getKey()
  const bin = Uint8Array.from(atob(ciphertextB64), (c) => c.charCodeAt(0))
  const iv = bin.slice(0, 12)
  const data = bin.slice(12)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
  return new TextDecoder().decode(plain)
}

async function encrypt(plaintext: string): Promise<string> {
  const key = await getKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  )
  const out = new Uint8Array(iv.length + data.byteLength)
  out.set(iv)
  out.set(new Uint8Array(data), iv.length)
  return btoa(String.fromCharCode(...out))
}

async function validateToken(
  token: string,
  phoneId: string,
): Promise<{
  status: number
  error: string | null
  code: number | null
  display_phone_number: string | null
}> {
  const res = await fetch(
    `https://graph.facebook.com/v21.0/${phoneId}?access_token=${encodeURIComponent(token)}`,
    { method: 'GET' },
  )
  const j = await res.json().catch(() => ({}) as Record<string, unknown>)
  return {
    status: res.status,
    error: res.status === 200 ? null : ((j as any)?.error?.message ?? null),
    code: res.status === 200 ? null : ((j as any)?.error?.code ?? null),
    display_phone_number: res.status === 200 ? ((j as any)?.display_phone_number ?? null) : null,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (req.method !== 'GET' && req.method !== 'POST')
    return json({ error: 'method_not_allowed' }, 405)

  // app_id/app_secret: via headers (POST) OU via query string one-shot (GET de tool de
  // leitura) — a URL nunca é logada pela função; a query só existe em trânsito HTTPS
  // nesta chamada pontual e é descartada. Nenhum valor volta no relatório.
  const url = new URL(req.url)
  const appId = req.headers.get('x-wa-app-id') ?? url.searchParams.get('app_id') ?? ''
  const appSecret = req.headers.get('x-wa-app-secret') ?? url.searchParams.get('app_secret') ?? ''

  const report: Record<string, unknown> = {
    validated_old: false,
    exchange_ok: false,
    write_ok: false,
    error: null,
  }

  // GET sem headers = só o relatório de leitura (sem troca), para conferir estado
  if (req.method === 'GET' && (!appId || !appSecret)) {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: cfg } = await sb
      .schema('public')
      .from('client_whatsapp_config')
      .select('id, updated_at')
      .eq('agent_code', AGENT_CODE)
      .maybeSingle()
    return json({
      mode: 'read_only',
      config_id: cfg?.id ?? null,
      updated_at: cfg?.updated_at ?? null,
      note: 'para executar a troca, POST com x-wa-app-id/x-wa-app-secret',
    })
  }

  try {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: cfg, error } = await sb
      .schema('public')
      .from('client_whatsapp_config')
      .select('id, client_id, wa_access_token, wa_phone_number_id, updated_at')
      .eq('agent_code', AGENT_CODE)
      .maybeSingle()
    if (error || !cfg)
      return json(
        { ...report, error: 'config não encontrada', detail: error?.message ?? null },
        404,
      )

    report.config_id = cfg.id

    // 1. Valida o token atual (cifrado em wa_access_token)
    const currentToken = await decrypt(cfg.wa_access_token)
    report.current_token_len = currentToken.length
    const cur = await validateToken(currentToken, cfg.wa_phone_number_id)
    report.validated_old = cur.status === 200
    report.current_token_status = cur.status
    report.current_token_error = cur.error
    report.current_token_code = cur.code
    if (!cur.status || cur.status !== 200) {
      report.error = `token atual falhou na validação (status ${cur.status}): ${cur.error ?? 'sem detalhe'}`
      return json(report, 200)
    }

    // 2. fb_exchange_token → longa duração
    const exRes = await fetch(
      `https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token` +
        `&client_id=${encodeURIComponent(appId)}` +
        `&client_secret=${encodeURIComponent(appSecret)}` +
        `&fb_exchange_token=${encodeURIComponent(currentToken)}`,
      { method: 'GET' },
    )
    const exJson = await exRes.json().catch(() => ({}) as Record<string, unknown>)
    report.exchange_status = exRes.status
    if (exRes.status !== 200 || !(exJson as any)?.access_token) {
      report.error = (exJson as any)?.error
        ? `Graph API ${(exJson as any).error.code}: ${(exJson as any).error.message}`
        : 'resposta inesperada da Meta no exchange'
      return json(report, 200)
    }
    report.exchange_ok = true
    report.expires_in = (exJson as any).expires_in ?? null
    report.expires_at =
      (exJson as any).expires_in != null
        ? new Date(Date.now() + (exJson as any).expires_in * 1000).toISOString()
        : null
    const longToken = (exJson as any).access_token as string
    report.new_token_len = longToken.length

    // 3. Valida o token novo — só grava se der 200
    const nv = await validateToken(longToken, cfg.wa_phone_number_id)
    report.new_token_status = nv.status
    report.new_token_error = nv.error
    report.new_token_display = nv.display_phone_number
    if (nv.status !== 200) {
      report.error = `token novo falhou na validação (status ${nv.status}): ${nv.error ?? 'sem detalhe'} — NADA gravado`
      return json(report, 200)
    }

    // 4. Grava cifrado, só na linha do agente
    const enc = await encrypt(longToken)
    const { data: upd, error: updErr } = await sb
      .schema('public')
      .from('client_whatsapp_config')
      .update({ wa_access_token: enc, updated_at: new Date().toISOString() })
      .eq('id', cfg.id)
      .select('id, updated_at')
    report.write_ok = !updErr
    report.update_error = updErr?.message ?? null
    report.update_rows = upd?.length ?? 0
    return json(report, 200)
  } catch (e) {
    report.error = (e as Error)?.message ?? String(e)
    return json(report, 500)
  }
})
