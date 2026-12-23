// Detalhe estruturado de falha — salvo em wa_message_log.payload (JSON) quando a
// linha 'out' fica com status 'send_failed'. Nunca contém tokens nem chaves:
// apenas o corpo estruturado (código/mensagem de erro) devolvido pela API,
// truncado para caber com folga em uma coluna text/jsonb.

export type AiSendDetail = {
  stage?: string
  status?: number
  error?: unknown
  raw?: string
}

const MAX_RAW_CHARS = 1_000
const MAX_JSON_CHARS = 1_000

// Mantém só o que serve para diagnóstico e corta o que for grande demais.
export function sanitizeAiDetail(detail: AiSendDetail | null): AiSendDetail | null {
  if (!detail) return null
  const out: AiSendDetail = {}
  if (typeof detail.stage === 'string' && detail.stage) out.stage = detail.stage
  if (typeof detail.status === 'number') out.status = detail.status
  if (detail.error !== undefined) {
    try {
      const json = JSON.stringify(detail.error)
      out.error = json.length > MAX_JSON_CHARS ? `${json.slice(0, MAX_JSON_CHARS)}…` : detail.error
    } catch {
      out.error = String(detail.error).slice(0, MAX_JSON_CHARS)
    }
  }
  if (typeof detail.raw === 'string' && detail.raw) {
    out.raw = detail.raw.slice(0, MAX_RAW_CHARS)
  }
  return Object.keys(out).length ? out : null
}

// Mesmo contrato para o detalhe do envio WhatsApp.
export function sanitizeWaDetail(detail: AiSendDetail | null): AiSendDetail | null {
  return sanitizeAiDetail(detail)
}
