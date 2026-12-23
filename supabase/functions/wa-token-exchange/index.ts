// Função TEMPORÁRIA de diagnóstico/operação pontual: converte o token de curta duração
// da Meta WhatsApp do cliente FS em token de longa duração (~60 dias) via fb_exchange_token,
// valida o token novo com um GET leve e grava de volta cifrado em client_whatsapp_config.
// SERÁ REMOVIDA após a operação — não é parte do produto.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const body = await req.json().catch(() => ({}))
  const agentCode = body?.agent_code
  const appId = body?.app_id
  const appSecret = body?.app_secret

  if (!agentCode) return json({ error: 'agent_code é obrigatório' }, 400)

  try {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: cfg, error } = await sb
      .schema('public')
      .from('client_whatsapp_config')
      .select('id, client_id, wa_access_token, wa_phone_number_id')
      .eq('agent_code', agentCode)
      .maybeSingle()
    if (error || !cfg) return json({ error: 'config não encontrada', detail: error?.message }, 404)

    const report: Record<string, unknown> = { config_id: cfg.id, client_id: cfg.client_id }

    // 1. Valida o token atual (sempre executa, como fallback de diagnóstico)
    const currentToken = await decrypt(cfg.wa_access_token)
    const currentRes = await fetch(
      `https://graph.facebook.com/v21.0/${cfg.wa_phone_number_id}?access_token=${currentToken}`,
      { method: 'GET' },
    )
    report.current_token_status = currentRes.status
    const currentJson = await currentRes.json().catch(() => ({}))
    report.current_token_error =
      currentRes.status === 200 ? null : (currentJson?.error?.message ?? null)
    report.current_token_code =
      currentRes.status === 200 ? null : (currentJson?.error?.code ?? null)

    // 2. Troca por longa duração (só se app_id/secret forem fornecidos na chamada)
    if (appId && appSecret) {
      const exchangeUrl =
        `https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token` +
        `&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}` +
        `&fb_exchange_token=${encodeURIComponent(currentToken)}`
      const exRes = await fetch(exchangeUrl, { method: 'GET' })
      const exJson = await exRes.json().catch(() => ({}))
      report.exchange_status = exRes.status

      if (exRes.status === 200 && exJson?.access_token) {
        const longToken: string = exJson.access_token
        const expiresIn: number = exJson.expires_in ?? 0
        const expiresAt = new Date(Date.now() + expiresIn * 1000)
        report.expires_in_seconds = expiresIn
        report.expires_at = expiresAt.toISOString()

        // 3. Valida o token novo com GET leve
        const newRes = await fetch(
          `https://graph.facebook.com/v21.0/${cfg.wa_phone_number_id}?access_token=${longToken}`,
          { method: 'GET' },
        )
        report.new_token_status = newRes.status
        const newJson = await newRes.json().catch(() => ({}))
        report.new_token_display =
          newRes.status === 200 ? (newJson?.display_phone_number ?? null) : null
        report.new_token_error = newRes.status === 200 ? null : (newJson?.error?.message ?? null)

        if (newRes.status === 200) {
          const enc = await encrypt(longToken)
          const { error: updErr } = await sb
            .schema('public')
            .from('client_whatsapp_config')
            .update({ wa_access_token: enc, updated_at: new Date().toISOString() })
            .eq('id', cfg.id)
          report.update_ok = !updErr
          report.update_error = updErr?.message ?? null
          report.token_length_prefix = `${enc.slice(0, 6)}… (cifrado)`
        } else {
          report.update_ok = false
          report.update_error = 'token novo falhou na validação — config NÃO alterada'
        }
      } else {
        report.exchange_error =
          exJson?.error?.message ?? exJson?.error?.type ?? 'resposta inesperada da Meta'
        report.exchange_error_code = exJson?.error?.code ?? null
      }
    } else {
      report.exchange_skipped = 'app_id/app_secret não fornecidos na chamada'
    }

    return json(report)
  } catch (e) {
    return json({ error: e?.message ?? String(e) }, 500)
  }
})
