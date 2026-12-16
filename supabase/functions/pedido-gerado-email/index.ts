import { corsHeaders } from '../_shared/cors.ts'
import { getSupabaseClient, jsonBody, errorBody } from '../_shared/supabase.ts'

/**
 * pedido-gerado-email
 * -------------------
 * Feature 'chamados_email_pedido_gerado' (catálogo de features/versões):
 * quando uma demanda é marcada como "Pedido Gerado", envia UM ÚNICO e-mail ao
 * solicitante com TODOS os números de Pedido de Compras (PO) encontrados na
 * timeline da tarefa.
 *
 * Gatilho: o frontend (TaskDetailsSheet.processStatusChange) invoca esta função
 * em fire-and-forget logo após o save do status — falha de e-mail NUNCA falha a
 * operação do usuário.
 *
 * Checagem da feature (server-side): cliente da tarefa → clients.version_id →
 * version_features → system_features.feature_key = 'chamados_email_pedido_gerado'.
 * Cliente sem a feature (ou sem versão vinculada): NADA é enviado.
 *
 * Extração do(s) PO(s): padrão PO + 10 dígitos (regex /PO\s*(\d{10})/i) na
 * timeline, priorizando comentários do responsável e depois registros de anexo
 * (ex.: "Adicionou um novo anexo: PO 4500205025.pdf").
 *
 * PO não encontrado: NENHUM e-mail é enviado; registro discreto na timeline
 * ("PO não identificado para envio ao solicitante") + log em feature_email_logs.
 *
 * Auditoria: todo resultado vai para feature_email_logs (RLS Master/Admin).
 *
 * POST { task_id: string }
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PO_RE = /PO\s*(\d{10})/gi
const FEATURE_KEY = 'chamados_email_pedido_gerado'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

/** Extrai POs (PO + exatamente 10 dígitos) de um conteúdo, em ordem de aparição, sem duplicar. */
function extractPos(content: string, already: Set<string>): string[] {
  const found: string[] = []
  let m: RegExpExecArray | null
  PO_RE.lastIndex = 0
  while ((m = PO_RE.exec(content)) !== null) {
    const po = m[1]
    if (!already.has(po)) {
      already.add(po)
      found.push(po)
    }
  }
  return found
}

async function sendViaResend(
  from: string,
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<{ ok: boolean; status: number; detail: string }> {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  if (!apiKey) {
    return { ok: false, status: 0, detail: 'RESEND_API_KEY não configurada no backend' }
  }

  const res = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, html, text }),
  })

  const detail = await res.text()
  if (!res.ok) {
    console.error(`Resend falhou com status ${res.status}: ${detail}`)
  }
  return { ok: res.ok, status: res.status, detail }
}

function buildEmail(opts: {
  requesterName: string
  taskNumber: string
  taskTitle: string
  pos: string[]
  poGeneratedDate: string | null
  responsibleName: string
}): { subject: string; html: string; text: string } {
  const { requesterName, taskNumber, taskTitle, pos, poGeneratedDate, responsibleName } = opts

  const subject = `Pedido(s) de Compras gerado(s) — Demanda ${taskNumber}`

  const posHtml = pos
    .map(
      (po) =>
        `<tr><td style="padding:8px 14px;border:1px solid #e5e7eb;font-family:Arial,sans-serif;font-size:14px;color:#111827;font-weight:bold;">${escapeHtml(
          po,
        )}</td></tr>`,
    )
    .join('')

  const posText = pos.map((po) => `  • ${po}`).join('\n')

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#f9fafb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:24px 0;">
      <tr><td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;border:1px solid #e5e7eb;">
          <tr><td style="padding:24px 32px 0 32px;font-family:Arial,sans-serif;">
            <h2 style="margin:0 0 16px 0;font-size:18px;color:#111827;">Pedido(s) de Compras gerado(s)</h2>
            <p style="margin:0 0 12px 0;font-size:14px;color:#374151;line-height:1.6;">Olá, <strong>${escapeHtml(requesterName)}</strong>,</p>
            <p style="margin:0 0 16px 0;font-size:14px;color:#374151;line-height:1.6;">O pedido de compras da sua demanda foi gerado.</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px 0;background:#f9fafb;border-radius:6px;">
              <tr><td style="padding:12px 14px;font-family:Arial,sans-serif;font-size:14px;color:#374151;line-height:1.7;">
                <strong>Chamado:</strong> ${escapeHtml(taskNumber)}<br/>
                <strong>Título:</strong> ${escapeHtml(taskTitle || '—')}
              </td></tr>
            </table>
            <p style="margin:0 0 8px 0;font-size:14px;color:#374151;line-height:1.6;"><strong>Pedido(s) de Compras:</strong></p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px 0;border-collapse:collapse;">
              ${posHtml}
            </table>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px 0;background:#f9fafb;border-radius:6px;">
              <tr><td style="padding:12px 14px;font-family:Arial,sans-serif;font-size:14px;color:#374151;line-height:1.7;">
                <strong>Data de geração do pedido:</strong> ${escapeHtml(formatDate(poGeneratedDate))}<br/>
                <strong>Responsável:</strong> ${escapeHtml(responsibleName)}
              </td></tr>
            </table>
            <p style="margin:0 0 24px 0;font-size:14px;color:#374151;line-height:1.6;">Acompanhe no Painel de Chamados do Aurea.</p>
            <p style="margin:0 0 8px 0;font-size:14px;color:#374151;">Atenciosamente,</p>
            <p style="margin:0 0 24px 0;font-size:14px;color:#374151;"><strong>Equipe Facilities</strong></p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`

  const text = [
    'PEDIDO(S) DE COMPRAS GERADO(S)',
    '',
    `Olá, ${requesterName},`,
    '',
    `O pedido de compras da sua demanda foi gerado.`,
    '',
    `Chamado: ${taskNumber}`,
    `Título: ${taskTitle || '—'}`,
    '',
    'Pedido(s) de Compras:',
    posText,
    '',
    `Data de geração do pedido: ${formatDate(poGeneratedDate)}`,
    `Responsável: ${responsibleName}`,
    '',
    'Acompanhe no Painel de Chamados do Aurea.',
    '',
    'Atenciosamente,',
    'Equipe Facilities',
  ].join('\n')

  return { subject, html, text }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return errorBody('Método não permitido. Utilize POST.', 405)
  }

  // 1) Autenticação do chamador: JWT obrigatório
  const authHeader = req.headers.get('Authorization') || ''
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!jwt) {
    return errorBody('Autenticação ausente.', 401)
  }

  const supabase = getSupabaseClient()

  const { data: caller, error: callerError } = await supabase.auth.getUser(jwt)
  if (callerError || !caller?.user?.id) {
    return errorBody('Sessão inválida ou expirada.', 401)
  }

  const { data: callerProfile } = await supabase
    .from('profiles')
    .select('id, role, client_id, name, email')
    .eq('id', caller.user.id)
    .single()

  if (!callerProfile) {
    return errorBody('Perfil do chamador não encontrado.', 403)
  }

  // 2) Payload: { task_id }
  let payload: { task_id?: string }
  try {
    payload = await req.json()
  } catch {
    return errorBody('Payload inválido: JSON esperado.', 400)
  }
  const taskId = payload?.task_id
  if (!taskId) {
    return errorBody('Campo obrigatório ausente: task_id.', 400)
  }

  // 3) Tarefa (service role; isolamento garantido pelo client_id da tarefa +
  //    conferência explícita abaixo, padrão ai-api/he-approval-email)
  const { data: task } = await supabase
    .from('tasks')
    .select('id, client_id, task_number, title, po_generated_date, requester_id, assignee_id')
    .eq('id', taskId)
    .single()

  if (!task) {
    return errorBody('Tarefa não encontrada.', 404)
  }

  if (task.client_id && callerProfile.client_id && task.client_id !== callerProfile.client_id) {
    if (String(callerProfile.role || '') !== 'Master') {
      return errorBody('Tarefa pertence a outro cliente.', 403)
    }
  }

  // 4) Checagem da feature: cliente da tarefa → versão → version_features
  const { data: client } = await supabase
    .from('clients')
    .select('id, version_id')
    .eq('id', task.client_id)
    .single()

  let featureEnabled = false
  if (client?.version_id) {
    const { data: vf } = await supabase
      .from('version_features')
      .select('feature_id, system_features!inner(feature_key)')
      .eq('version_id', client.version_id)
      .eq('system_features.feature_key', FEATURE_KEY)
      .maybeSingle()
    featureEnabled = !!vf
  }

  if (!featureEnabled) {
    // Cliente sem a feature: NADA é enviado — comportamento atual preservado.
    console.log(
      `[${task.task_number}] Feature ${FEATURE_KEY} inativa para o cliente — nada enviado.`,
    )
    return jsonBody({ sent: false, skipped: 'feature_off' })
  }

  // 5) Timeline da tarefa: comentários primeiro, depois anexos (prioridade da spec)
  const { data: timeline } = await supabase
    .from('task_timeline')
    .select('content, action_type, created_at')
    .eq('task_id', task.id)
    .order('created_at', { ascending: true })

  const seen = new Set<string>()
  const commentsPos: string[] = []
  const attachmentPos: string[] = []
  const otherPos: string[] = []

  for (const entry of timeline || []) {
    const content = String(entry.content || '')
    if (entry.action_type === 'comment') {
      commentsPos.push(...extractPos(content, seen))
    } else if (entry.action_type === 'attachment') {
      attachmentPos.push(...extractPos(content, seen))
    } else {
      otherPos.push(...extractPos(content, seen))
    }
  }

  const pos = [...commentsPos, ...attachmentPos, ...otherPos]

  // 6) PO não encontrado: nenhum e-mail; aviso discreto na timeline + log de auditoria
  if (pos.length === 0) {
    const msg = 'PO não identificado para envio ao solicitante'
    console.warn(`[${task.task_number}] ${msg}`)

    await supabase.from('task_timeline').insert({
      task_id: task.id,
      user_id: callerProfile.id,
      content: msg,
      action_type: 'comment',
    })

    await supabase.from('feature_email_logs').insert({
      client_id: task.client_id,
      task_id: task.id,
      task_number: task.task_number,
      feature_key: FEATURE_KEY,
      recipient_email: null,
      pos_found: [],
      sent: false,
      error_message: msg,
      created_by: callerProfile.id,
    })

    return jsonBody({ sent: false, skipped: 'po_not_found' })
  }

  // 7) Evita e-mail duplicado: mesmo chamado com exatamente os mesmos POs já
  //    enviado com sucesso anteriormente não reenvia (status pode ser revertido).
  const { data: alreadySent } = await supabase
    .from('feature_email_logs')
    .select('id, pos_found')
    .eq('task_id', task.id)
    .eq('feature_key', FEATURE_KEY)
    .eq('sent', true)

  const samePosAlreadySent = (alreadySent || []).some(
    (row) =>
      Array.isArray(row.pos_found) &&
      row.pos_found.length === pos.length &&
      [...pos].sort().every((po, i) => [...(row.pos_found as string[])].sort()[i] === po),
  )

  if (samePosAlreadySent) {
    console.log(`[${task.task_number}] E-mail já enviado para os mesmos POs — não reenvia.`)
    return jsonBody({ sent: false, skipped: 'already_sent' })
  }

  // 8) Destinatário: e-mail do solicitante do chamado
  let requesterEmail: string | null = null
  let requesterName = 'Solicitante'
  if (task.requester_id) {
    const { data: requester } = await supabase
      .from('profiles')
      .select('name, email')
      .eq('id', task.requester_id)
      .single()
    if (requester) {
      requesterName = String(requester.name || 'Solicitante')
      const email = String(requester.email || '').trim()
      if (email && EMAIL_RE.test(email)) requesterEmail = email
    }
  }

  if (!requesterEmail) {
    const msg = 'E-mail do solicitante não encontrado — envio não realizado'
    console.warn(`[${task.task_number}] ${msg}`)
    await supabase.from('feature_email_logs').insert({
      client_id: task.client_id,
      task_id: task.id,
      task_number: task.task_number,
      feature_key: FEATURE_KEY,
      recipient_email: null,
      pos_found: pos,
      sent: false,
      error_message: msg,
      created_by: callerProfile.id,
    })
    return jsonBody({ sent: false, skipped: 'requester_email_missing' })
  }

  // 9) UM ÚNICO e-mail com TODOS os POs
  const from = Deno.env.get('RESEND_FROM') || 'nao-responder@aureafacilities.com'
  const { subject, html, text } = buildEmail({
    requesterName,
    taskNumber: task.task_number,
    taskTitle: task.title || '',
    pos,
    poGeneratedDate: task.po_generated_date || null,
    responsibleName: String(callerProfile.name || 'Equipe Facilities'),
  })

  const result = await sendViaResend(from, requesterEmail, subject, html, text)

  await supabase.from('feature_email_logs').insert({
    client_id: task.client_id,
    task_id: task.id,
    task_number: task.task_number,
    feature_key: FEATURE_KEY,
    recipient_email: requesterEmail,
    pos_found: pos,
    sent: result.ok,
    error_message: result.ok
      ? null
      : `Falha ao enviar (HTTP ${result.status || 'n/a'}): ${result.detail.slice(0, 500)}`,
    created_by: callerProfile.id,
  })

  if (!result.ok) {
    // Envio nunca deve falhar a operação do usuário: erro logado silenciosamente.
    return jsonBody({ sent: false, error: 'Falha no envio do e-mail (registrada no log).' })
  }

  console.log(
    `[${task.task_number}] E-mail aceito pelo Resend (status ${result.status}) para ${requesterEmail} com ${pos.length} PO(s).`,
  )
  return jsonBody({ sent: true, pos, recipient: requesterEmail })
})
