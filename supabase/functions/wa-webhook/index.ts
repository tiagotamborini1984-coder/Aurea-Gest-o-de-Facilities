// Edge function: wa-webhook — FASE 1 do Agente WhatsApp do Aurea (INERTE).
//
// Rota: /functions/v1/wa-webhook/{agent_code}
//   GET  → verificação do webhook da Meta Cloud API (hub.challenge / hub.verify_token)
//   POST → payload de mensagens da Meta; fase 1 apenas REGISTRA em wa_message_log
//          e responde 200. NÃO chama IA, NÃO responde mensagem (nenhum comportamento
//          novo para usuários finais).
//
// Isolamento multi-tenant: o agent_code na URL identifica o cliente. A função usa a
// service role (contorna RLS) mas SEMPRE filtra por client_id/agent_code — mesma
// abordagem da ai-api e da horas-extras-api.
//
// Segurança de credenciais: nenhum token/chave descriptografado é logado ou
// devolvido em resposta. O access token da Meta nem é descriptografado nesta fase.
//
// Verify token: compartilhado, no secret WA_WEBHOOK_VERIFY_TOKEN (simples e único; v2
// cada cliente usa a MESMA URL de verificação com o agent_code dele na rota).

import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { clientHasWaFeature } from '../_shared/wa-feature.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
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

// Extrai a primeira mensagem do payload padrão da Meta Cloud API.
function extractMessage(payload: any): {
  from: string | null
  to: string | null
  body: string | null
  messageId: string | null
  status: string | null
} | null {
  const entry = Array.isArray(payload?.entry) ? payload.entry[0] : null
  const change = Array.isArray(entry?.changes) ? entry.changes[0] : null
  const value = change?.value ?? null
  if (!value) return null

  // Mensagens recebidas (statuses vem em value.statuses, mensagens em value.messages)
  const msg = Array.isArray(value.messages) ? value.messages[0] : null
  if (msg) {
    const text =
      msg.text?.body ??
      msg.button?.text ??
      msg.interactive?.button_reply?.title ??
      msg.interactive?.list_reply?.title ??
      null
    return {
      from: msg.from ?? null,
      to: value.metadata?.display_phone_number ?? null,
      body: text,
      messageId: msg.id ?? null,
      status: 'received',
    }
  }

  const st = Array.isArray(value.statuses) ? value.statuses[0] : null
  if (st) {
    return {
      from: value.metadata?.display_phone_number ?? null,
      to: st.recipient_id ?? null,
      body: null,
      messageId: st.id ?? null,
      status: st.status ?? null,
    }
  }
  return null
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const url = new URL(req.url)
  // /functions/v1/wa-webhook/{agent_code} — ignora prefixo e pega o último segmento
  const segments = url.pathname.split('/').filter(Boolean)
  const agentCode = segments[segments.length - 1] ?? ''

  if (!agentCode) {
    return json(404, { error: 'not_found' })
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  })

  // GET → verificação da Meta Cloud API
  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode')
    const token = url.searchParams.get('hub.verify_token')
    const challenge = url.searchParams.get('hub.challenge')
    const expected = Deno.env.get('WA_WEBHOOK_VERIFY_TOKEN') ?? ''

    if (mode === 'subscribe' && token && token === expected && challenge) {
      // Gate da feature: mesmo na verificação, o webhook não responde para
      // cliente cujo agent_code existe mas está sem 'agente_whatsapp_base'
      // na versão contratada (404 genérico, sem vazar informação).
      const { data: gateConfig } = await supabase
        .from('client_whatsapp_config')
        .select('client_id')
        .eq('agent_code', agentCode)
        .maybeSingle()
      if (gateConfig && !(await clientHasWaFeature(supabase, gateConfig.client_id))) {
        return new Response('not found', { status: 404 })
      }
      return new Response(challenge, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      })
    }
    // Token errado → 403 sem vazar detalhes
    return new Response('forbidden', { status: 403 })
  }

  if (req.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' })
  }

  // POST → fase 1: apenas registra a mensagem recebida (inerte)
  let payload: any = null
  try {
    payload = await req.json()
  } catch {
    return json(400, { error: 'invalid_payload' })
  }

  // Identifica o cliente pelo agent_code — se não existir ou inativo, 404 genérico
  const { data: config, error: configError } = await supabase
    .from('client_whatsapp_config')
    .select('id, client_id, is_active, wa_phone_number_id, agent_code')
    .eq('agent_code', agentCode)
    .maybeSingle()

  if (configError || !config) {
    return json(404, { error: 'not_found' })
  }

  if (!config.is_active) {
    return json(404, { error: 'not_found' })
  }

  // Gate da feature: cliente precisa ter 'agente_whatsapp_base' ativa na versão
  // contratada (clients.version_id → version_features → system_features).
  // Cliente sem a feature (ou que a perdeu) → mesmo 404 genérico de
  // agente desconhecido/inativo, sem vazar informação.
  if (!(await clientHasWaFeature(supabase, config.client_id))) {
    return json(404, { error: 'not_found' })
  }

  const message = extractMessage(payload)

  // Registra a mensagem (auditoria para a fase 2) — nunca loga credenciais
  const { error: insertError } = await supabase.from('wa_message_log').insert({
    client_id: config.client_id,
    direction: 'in',
    wa_from: message?.from ?? null,
    wa_to: message?.to ?? null,
    body: message?.body ?? null,
    message_id: message?.messageId ?? null,
    status: message?.status ?? 'received',
    payload,
  })

  if (insertError) {
    console.error('wa_message_log insert failed:', insertError.message)
    return json(500, { error: 'internal_error' })
  }

  // Meta espera 200 rápido; fase 1 NÃO responde nada ao remetente
  return json(200, { received: true })
})

// Export auxiliar: gera um agent_code a partir do nome do cliente (usado pela
// tela Master quando o slug desejado já estiver tomado). Mantido no mesmo arquivo
// para reaproveitamento futuro (fase 2).
export function suggestedAgentCode(clientName: string): string {
  return slugify(clientName)
}
