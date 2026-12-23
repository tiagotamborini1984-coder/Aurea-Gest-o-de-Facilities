// Edge function: wa-webhook — Agente WhatsApp do Aurea (FASE 2).
//
// Rota: /functions/v1/wa-webhook/{agent_code}
//   GET  → verificação do webhook da Meta Cloud API (hub.challenge / hub.verify_token)
//   POST → payload de mensagens da Meta; REGISTRA em wa_message_log (Fase 1, intocada)
//          e, se o agente do cliente está ativo com IA configurada, gera resposta via
//          Groq (API-compatível com OpenAI) e envia de volta pela Cloud API do WhatsApp.
//
// Fase 1 preservada: logging primeiro (nunca perder registro), verificação,
// 404 genérico quando agente inativo/sem feature, e 200 rápido à Meta.
// A resposta automática roda DEPOIS do insert no log — erros de IA/envio são só
// console.error + linha 'out' com status send_failed; nunca mudam a resposta à Meta.
//
// Diagnóstico de falha (novo): a linha 'out' guarda em body SEMPRE o texto gerado
// pela IA (mesmo quando o envio falha) e, em payload, um JSON com o estágio
// (ia|send|excecao) e o erro estruturado devolvido pela API — sem tokens nem chaves.
//
// Isolamento multi-tenant: o agent_code na URL identifica o cliente. A função usa a
// service role (contorna RLS) mas SEMPRE filtra por client_id/agent_code.
//
// Segurança de credenciais: nenhum token/chave descriptografado é logado ou
// devolvido em resposta.
//
// Verify token: compartilhado, no secret WA_WEBHOOK_VERIFY_TOKEN.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { clientHasWaFeature } from '../_shared/wa-feature.ts'
import type { AiSendDetail } from '../_shared/wa-detail.ts'
import { sanitizeAiDetail, sanitizeWaDetail } from '../_shared/wa-detail.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

// IA/envio têm tempo limitado para não prender a função por muito tempo.
const AI_TIMEOUT_MS = 15_000
const WA_SEND_TIMEOUT_MS = 15_000

// Prompt padrão embutido — usado quando a config não tem instruções personalizadas.
// Pronto para personalização futura (coluna de prompt na config; sem tela nova aqui).
const DEFAULT_SYSTEM_PROMPT = [
  'Você é o assistente virtual da empresa no WhatsApp. Tom profissional e prestativo,',
  'em português do Brasil. Responda de forma curta e direta (no máximo 3 parágrafos',
  'curtos), sem markdown. Se não souber a informação ou ela depender de atendimento',
  'humano, diga com educação que a equipe responsável entrará em contato e evite',
  'inventar dados.',
].join(' ')

type WaConfig = {
  id: string
  client_id: string
  is_active: boolean
  wa_phone_number_id: string | null
  wa_access_token: string | null
  ai_provider: string | null
  ai_api_key: string | null
  ai_model: string | null
  agent_code: string
}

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

// ---------- Criptografia AES-256-GCM (mesma chave/da wa-admin) ----------

const encoder = new TextEncoder()

async function getKey(): Promise<CryptoKey | null> {
  const raw = Deno.env.get('CREDENTIALS_ENCRYPTION_KEY')
  if (!raw) return null
  // String arbitrária → chave de 32 bytes via SHA-256 (determinística)
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(raw))
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['decrypt'])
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

// ---------- Extração da mensagem (Fase 1, intocada) ----------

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

// ---------- FASE 2: resposta automática ----------

// Base URL da IA por provedor. Groq é API-compatível com OpenAI (chat/completions).
function aiBaseUrl(provider: string | null): string | null {
  switch (provider) {
    case 'groq':
      return 'https://api.groq.com/openai/v1'
    case 'openai':
      return 'https://api.openai.com/v1'
    default:
      return null
  }
}

async function generateAiReply(opts: {
  baseUrl: string
  apiKey: string
  model: string
  systemPrompt: string
  incomingText: string
}): Promise<{ reply: string | null; detail: AiSendDetail }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS)
  try {
    const res = await fetch(`${opts.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: opts.model,
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: opts.incomingText },
        ],
        temperature: 0.4,
        max_tokens: 600,
      }),
      signal: controller.signal,
    })
    if (!res.ok) {
      const raw = await res.text().catch(() => '')
      console.error(`IA chat/completions HTTP ${res.status}: ${raw.slice(0, 500)}`)
      return {
        reply: null,
        detail: sanitizeAiDetail({ stage: 'ia', status: res.status, raw }),
      }
    }
    const data = await res.json()
    const text = data?.choices?.[0]?.message?.content
    const reply = typeof text === 'string' && text.trim() ? text.trim() : null
    return reply
      ? { reply, detail: null }
      : {
          reply: null,
          detail: sanitizeAiDetail({
            stage: 'ia',
            status: 200,
            error: { message: 'resposta da IA sem texto utilizável' },
          }),
        }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error('Chamada de IA falhou:', message)
    return { reply: null, detail: { stage: 'ia', error: { message } } }
  } finally {
    clearTimeout(timer)
  }
}

async function sendWhatsAppText(opts: {
  phoneNumberId: string
  accessToken: string
  to: string
  body: string
}): Promise<{ ok: boolean; detail: AiSendDetail | null }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), WA_SEND_TIMEOUT_MS)
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${opts.phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: opts.to,
        type: 'text',
        text: { preview_url: false, body: opts.body },
      }),
      signal: controller.signal,
    })
    if (!res.ok) {
      const raw = await res.text().catch(() => '')
      console.error(
        `WhatsApp Cloud API HTTP ${res.status} ao enviar resposta: ${raw.slice(0, 500)}`,
      )
      return { ok: false, detail: sanitizeWaDetail({ stage: 'send', status: res.status, raw }) }
    }
    return { ok: true, detail: null }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error('Envio WhatsApp falhou:', message)
    return { ok: false, detail: { stage: 'send', error: { message } } }
  } finally {
    clearTimeout(timer)
  }
}

// Registra a resposta (direction 'out') — o log 'in' da Fase 1 fica intacto.
// body recebe SEMPRE o texto gerado pela IA (mesmo quando o envio falha);
// payload recebe o detalhe estruturado do erro (sanitizado, sem tokens/chaves).
async function logOutgoingMessage(
  supabase: ReturnType<typeof createClient>,
  clientId: string,
  from: string | null,
  to: string | null,
  body: string,
  sendOk: boolean,
  detail: AiSendDetail | null,
): Promise<void> {
  const { error } = await supabase.from('wa_message_log').insert({
    client_id: clientId,
    direction: 'out',
    wa_from: from,
    wa_to: to,
    body: body || null,
    message_id: null,
    status: sendOk ? 'sent' : 'send_failed',
    payload: sendOk ? null : sanitizeWaDetail(detail),
  })
  if (error) {
    console.error('wa_message_log insert (out) failed:', error.message)
  }
}

// Fluxo completo da resposta automática. Roda DEPOIS que a Meta recebeu 200
// (via EdgeRuntime.waitUntil) e NUNCA lança erro: todo falha é console.error
// e, quando aplicável, linha 'out' com status send_failed + payload de detalhe.
async function processAutoReply(
  supabase: ReturnType<typeof createClient>,
  config: WaConfig,
  incomingText: string,
  fromNumber: string,
  waTo: string | null,
): Promise<void> {
  try {
    const provider = (config.ai_provider ?? '').trim() || null
    const model = (config.ai_model ?? '').trim() || null
    const phoneNumberId = (config.wa_phone_number_id ?? '').trim() || null

    if (!provider || !model || !phoneNumberId) {
      console.error('Auto-resposta abortada: provedor/modelo/phone_number_id ausentes')
      await logOutgoingMessage(supabase, config.client_id, null, fromNumber, '', false, {
        stage: 'config',
        error: {
          message: 'config incompleta: provedor/modelo/phone_number_id ausentes',
          provider,
          model,
          has_phone_number_id: Boolean(phoneNumberId),
        },
      })
      return
    }

    const baseUrl = aiBaseUrl(provider)
    if (!baseUrl) {
      console.error(`Auto-resposta abortada: provedor de IA sem suporte (${provider})`)
      await logOutgoingMessage(supabase, config.client_id, null, fromNumber, '', false, {
        stage: 'config',
        error: { message: `provedor de IA sem suporte (${provider})` },
      })
      return
    }

    const [apiKey, accessToken] = await Promise.all([
      decrypt(String(config.ai_api_key ?? '')),
      decrypt(String(config.wa_access_token ?? '')),
    ])
    if (!apiKey) {
      console.error('Auto-resposta abortada: ai_api_key indisponível/descriptografia falhou')
      await logOutgoingMessage(supabase, config.client_id, null, fromNumber, '', false, {
        stage: 'config',
        error: { message: 'ai_api_key indisponível/descriptografia falhou' },
      })
      return
    }
    if (!accessToken) {
      console.error('Auto-resposta abortada: wa_access_token indisponível/descriptografia falhou')
      await logOutgoingMessage(supabase, config.client_id, null, fromNumber, '', false, {
        stage: 'config',
        error: { message: 'wa_access_token indisponível/descriptografia falhou' },
      })
      return
    }

    const { reply, detail: iaDetail } = await generateAiReply({
      baseUrl,
      apiKey,
      model,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      incomingText,
    })
    if (!reply) {
      await logOutgoingMessage(
        supabase,
        config.client_id,
        null,
        fromNumber,
        '',
        false,
        iaDetail ?? { stage: 'ia', error: { message: 'IA não retornou texto' } },
      )
      return
    }

    const { ok: sendOk, detail: sendDetail } = await sendWhatsAppText({
      phoneNumberId,
      accessToken,
      to: fromNumber,
      body: reply,
    })

    await logOutgoingMessage(
      supabase,
      config.client_id,
      null,
      fromNumber,
      reply,
      sendOk,
      sendDetail,
    )
  } catch (e) {
    console.error('processAutoReply erro inesperado:', e instanceof Error ? e.message : e)
    try {
      await logOutgoingMessage(
        supabase,
        config.client_id,
        null,
        fromNumber,
        '[erro inesperado na auto-resposta]',
        false,
        {
          stage: 'excecao',
          error: { message: e instanceof Error ? e.message : String(e) },
        },
      )
    } catch {
      // nada mais a fazer — a Meta já recebeu 200
    }
  }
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

  // GET → verificação da Meta Cloud API (Fase 1, intocada)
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

  // POST → registra a mensagem recebida (Fase 1) e, se configurado, responde com IA
  let payload: any = null
  try {
    payload = await req.json()
  } catch {
    return json(400, { error: 'invalid_payload' })
  }

  // Identifica o cliente pelo agent_code — se não existir ou inativo, 404 genérico
  const { data: config, error: configError } = await supabase
    .from('client_whatsapp_config')
    .select(
      'id, client_id, is_active, wa_phone_number_id, wa_access_token, ai_provider, ai_api_key, ai_model, agent_code',
    )
    .eq('agent_code', agentCode)
    .maybeSingle()

  if (configError || !config) {
    return json(404, { error: 'not_found' })
  }

  // Toggle is_active controla a resposta automática: desligado → NÃO responde
  // (a mensagem nem é gravada, comportamento idêntico ao agente inexistente).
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

  // FASE 1 (intocada): registra a mensagem recebida — SEMPRE, antes de qualquer
  // tentativa de resposta; sem log, sem resposta automática.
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

  // FASE 2: resposta automática — só para mensagens RECEBIDAS com texto, e sempre
  // DEPOIS do log. Roda em background (EdgeRuntime.waitUntil) para a Meta receber
  // 200 imediatamente; se waitUntil não existir no runtime, roda de forma síncrona
  // antes do return (ainda 200, apenas um pouco mais lento).
  const waConfig = config as unknown as WaConfig
  if (message?.status === 'received' && message.body?.trim() && message.from) {
    const autoReply = processAutoReply(
      supabase,
      waConfig,
      message.body.trim(),
      message.from,
      message.to,
    )
    // @ts-expect-error — EdgeRuntime existe no runtime das edge functions Supabase
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
      // @ts-expect-error
      EdgeRuntime.waitUntil(autoReply)
    } else {
      await autoReply
    }
  }

  return json(200, { received: true })
})

// Export auxiliar: gera um agent_code a partir do nome do cliente (usado pela
// tela Master quando o slug desejado já estiver tomado).
export function suggestedAgentCode(clientName: string): string {
  return slugify(clientName)
}
