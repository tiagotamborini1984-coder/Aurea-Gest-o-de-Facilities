// Edge function: wa-admin — FASE 1 do Agente WhatsApp do Aurea.
//
// CRUD da configuração WhatsApp por cliente (client_whatsapp_config), chamado
// APENAS pelo painel Master (/admin/agente-whatsapp).
//
// Autenticação: JWT do usuário logado (Bearer); papel Master validado via profiles
// (service role). A RLS da tabela já é só-Master — validação aqui é defesa extra.
//
// Segurança: wa_access_token e ai_api_key são criptografados com AES-256-GCM
// (chave derivada do secret CREDENTIALS_ENCRYPTION_KEY) e NUNCA retornados em
// claro — a resposta só traz máscara "••••1234" (últimos 4 dígitos). Segredo
// vazio na requisição = preserva o existente (permite trocar só um campo). v3

import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { clientHasWaFeature, waFeatureStatusByClient } from '../_shared/wa-feature.ts'

const CORS = { ...corsHeaders, 'Content-Type': 'application/json' }
const encoder = new TextEncoder()

function jsonBody(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: CORS })
}

// ---------- Criptografia AES-256-GCM ----------

async function getKey(): Promise<CryptoKey | null> {
  const raw = Deno.env.get('CREDENTIALS_ENCRYPTION_KEY')
  if (!raw) return null
  // String arbitrária → chave de 32 bytes via SHA-256 (determinística)
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(raw))
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

async function encrypt(plaintext: string): Promise<string | null> {
  const key = await getKey()
  if (!key) return null
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext),
  )
  const bytes = new Uint8Array(iv.length + ciphertext.byteLength)
  bytes.set(iv, 0)
  bytes.set(new Uint8Array(ciphertext), iv.length)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

async function decrypt(stored: string): Promise<string | null> {
  try {
    const key = await getKey()
    if (!key) return null
    const bytes = Uint8Array.from(atob(stored), (c) => c.charCodeAt(0))
    const iv = bytes.slice(0, 12)
    const data = bytes.slice(12)
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
    return new TextDecoder().decode(plaintext)
  } catch {
    return null
  }
}

function mask(value: string | null | undefined): string | null {
  if (!value) return null
  return `••••${value.slice(-4)}`
}

// agent_code: minúsculas, números e hífen, 2–40 chars (amigável para URL)
function isValidAgentCode(code: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,39}$/.test(code)
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) {
    return jsonBody({ error: 'unauthorized' }, 401)
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
  const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  })

  const token = authHeader.replace('Bearer ', '')
  const { data: userData, error: userError } = await supabase.auth.getUser(token)
  if (userError || !userData?.user) {
    return jsonBody({ error: 'unauthorized' }, 401)
  }

  // Papel do chamador — via perfil no banco (service role)
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle()

  if (!profile || profile.role !== 'Master') {
    return jsonBody({ error: 'forbidden' }, 403)
  }

  // ---------- PATCH (toggle is_active) — mesmo contrato do POST ----------
  if (req.method === 'PATCH') {
    let body: Record<string, unknown> = {}
    try {
      body = await req.json()
    } catch {
      return jsonBody({ error: 'invalid_payload' }, 400)
    }
    const clientId = typeof body.client_id === 'string' ? body.client_id : ''
    if (!clientId || typeof body.is_active !== 'boolean') {
      return jsonBody({ error: 'client_id_required' }, 400)
    }
    // Gate da feature: cliente sem 'agente_whatsapp_base' na versão contratada
    // não pode ativar o agente (defesa no servidor — a tela também bloqueia).
    if (body.is_active && !(await clientHasWaFeature(supabase, clientId))) {
      return jsonBody({ error: 'feature_not_contracted' }, 403)
    }
    const { error } = await supabase
      .from('client_whatsapp_config')
      .update({ is_active: body.is_active, updated_at: new Date().toISOString() })
      .eq('client_id', clientId)
    if (error) return jsonBody({ error: 'db_error', detail: error.message }, 500)
    return jsonBody({ ok: true, is_active: body.is_active })
  }

  // ---------- GET ----------
  if (req.method === 'GET') {
    const action = new URL(req.url).searchParams.get('action') ?? 'configs'

    if (action === 'clients') {
      const { data, error } = await supabase
        .from('clients')
        .select('id, name, status')
        .order('name')
      if (error) return jsonBody({ error: 'db_error' }, 500)
      return jsonBody({ clients: data ?? [] })
    }

    const { data: configs, error } = await supabase
      .from('client_whatsapp_config')
      .select('*')
      .order('updated_at', { ascending: false })

    if (error) return jsonBody({ error: 'db_error' }, 500)

    // Status da feature 'agente_whatsapp_base' por cliente (versão contratada),
    // para a tela bloquear o toggle com aviso claro quando o cliente não tem a feature.
    const featureStatus = await waFeatureStatusByClient(supabase)

    // Nunca devolve segredo em claro — só máscara e flag de preenchimento
    const safe = await Promise.all(
      (configs ?? []).map(async (c: Record<string, unknown>) => ({
        id: c.id,
        client_id: c.client_id,
        agent_code: c.agent_code,
        is_active: c.is_active,
        wa_phone_number_id: c.wa_phone_number_id,
        wa_business_account_id: c.wa_business_account_id,
        ai_provider: c.ai_provider,
        ai_model: c.ai_model,
        has_wa_access_token: Boolean(c.wa_access_token),
        wa_access_token_masked: mask(await decrypt(String(c.wa_access_token ?? ''))),
        has_ai_api_key: Boolean(c.ai_api_key),
        ai_api_key_masked: mask(await decrypt(String(c.ai_api_key ?? ''))),
        updated_at: c.updated_at,
      })),
    )

    return jsonBody({ configs: safe, feature_status: featureStatus })
  }

  // ---------- POST ----------
  if (req.method !== 'POST') {
    return jsonBody({ error: 'method_not_allowed' }, 405)
  }

  let body: Record<string, unknown> = {}
  try {
    body = await req.json()
  } catch {
    return jsonBody({ error: 'invalid_payload' }, 400)
  }

  const clientId = typeof body.client_id === 'string' ? body.client_id : ''
  if (!clientId) {
    return jsonBody({ error: 'client_id_required' }, 400)
  }

  const { data: existing } = await supabase
    .from('client_whatsapp_config')
    .select('*')
    .eq('client_id', clientId)
    .maybeSingle()

  // agent_code: fornecido, ou derivado do nome do cliente
  let agentCode =
    typeof body.agent_code === 'string' && body.agent_code.trim() ? slugify(body.agent_code) : null

  if (!agentCode) {
    const { data: client } = await supabase
      .from('clients')
      .select('name')
      .eq('id', clientId)
      .maybeSingle()
    agentCode = slugify(client?.name ?? clientId.slice(0, 8))
  }

  if (!agentCode || !isValidAgentCode(agentCode)) {
    return jsonBody({ error: 'invalid_agent_code' }, 400)
  }

  // Regeneração explícita (tela Master): força um código NOVO, mesmo que o
  // slug do nome do cliente continue disponível.
  const forceNewCode = body.regenerate_code === true

  // Garante unicidade do agent_code (se tomado por outro cliente, acrescenta sufixo)
  if (forceNewCode || existing?.agent_code !== agentCode) {
    let candidate = forceNewCode
      ? `${agentCode}-${Math.random().toString(36).slice(2, 6)}`
      : agentCode
    for (let i = 0; i < 5; i++) {
      const { data: taken } = await supabase
        .from('client_whatsapp_config')
        .select('id')
        .eq('agent_code', candidate)
        .maybeSingle()
      if (!taken || (!forceNewCode && taken.id === existing?.id)) break
      candidate = `${agentCode}-${Math.random().toString(36).slice(2, 6)}`
    }
    agentCode = candidate
  }

  const updates: Record<string, unknown> = {
    client_id: clientId,
    agent_code: agentCode,
    updated_at: new Date().toISOString(),
  }

  if (typeof body.wa_phone_number_id === 'string') {
    updates.wa_phone_number_id = body.wa_phone_number_id.trim() || null
  }
  if (typeof body.wa_business_account_id === 'string') {
    updates.wa_business_account_id = body.wa_business_account_id.trim() || null
  }
  if ('ai_provider' in body) {
    updates.ai_provider =
      body.ai_provider === 'openai' || body.ai_provider === 'gemini' || body.ai_provider === 'groq'
        ? body.ai_provider
        : null
  }
  if (typeof body.ai_model === 'string') {
    updates.ai_model = body.ai_model.trim() || null
  }

  // Segredos: criptografa SOMENTE se vieram na requisição (substituição explícita).
  if (typeof body.wa_access_token === 'string' && body.wa_access_token.trim()) {
    const encrypted = await encrypt(body.wa_access_token.trim())
    if (!encrypted) return jsonBody({ error: 'encryption_unavailable' }, 500)
    updates.wa_access_token = encrypted
  }
  if (typeof body.ai_api_key === 'string' && body.ai_api_key.trim()) {
    const encrypted = await encrypt(body.ai_api_key.trim())
    if (!encrypted) return jsonBody({ error: 'encryption_unavailable' }, 500)
    updates.ai_api_key = encrypted
  }

  // is_active só muda quando explicitamente pedido no payload
  if (typeof body.is_active === 'boolean') {
    // Gate da feature: só permite LIGAR o agente se o cliente tiver
    // 'agente_whatsapp_base' ativa na versão contratada. Desligar é sempre
    // permitido (nunca prende o Master com o agente ligado sem a feature).
    if (body.is_active === true && !(await clientHasWaFeature(supabase, clientId))) {
      return jsonBody({ error: 'feature_not_contracted' }, 403)
    }
    updates.is_active = body.is_active
  }

  if (existing) {
    const { error } = await supabase
      .from('client_whatsapp_config')
      .update(updates)
      .eq('id', existing.id)
    if (error) return jsonBody({ error: 'db_error', detail: error.message }, 500)
  } else {
    const { error } = await supabase.from('client_whatsapp_config').insert(updates)
    if (error) return jsonBody({ error: 'db_error', detail: error.message }, 500)
  }

  return jsonBody({
    ok: true,
    agent_code: agentCode,
    is_active: updates.is_active ?? existing?.is_active ?? false,
  })
})
