/**
 * Rascunho do "Novo Chamado" — PainelChamados (Gestão de Tarefas).
 *
 * Mesma família de bug das versões 0.0.1886/0.0.1890: o retorno de foco do
 * Alt+Tab dispara um focusin/pointerdown fantasma que o Radix interpreta como
 * interação fora do diálogo e o fecha, perdendo o que o usuário digitou.
 * Este módulo persiste o rascunho em sessionStorage conforme o usuário digita,
 * o PainelChamados o restaura ao reabrir o diálogo — inclusive após
 * recarregamento da aba — e o fechamento LEGÍTIMO (clique fora real,
 * Cancelar, X, ESC) o limpa.
 *
 * Chave única: `aurea_gestao_tarefas:new_ticket_draft`. Anexos (File[]) não
 * são persistidos — só os campos do formulário.
 */

const KEY = 'aurea_gestao_tarefas:new_ticket_draft'

export type NewTicketDraft = {
  plant_id: string
  type_id: string
  assignee_id: string
  title: string
  description: string
  participants_ids: string[]
  custom_due_date: string
  savedAt: number
}

function safeParse(raw: string | null): NewTicketDraft | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    return parsed
  } catch {
    return null
  }
}

/** Indica se o rascunho tem algum conteúdo que valha a pena restaurar. */
export function hasNewTicketDraftContent(
  draft: Partial<NewTicketDraft> | null | undefined,
): boolean {
  if (!draft) return false
  return Boolean(
    draft.plant_id ||
    draft.type_id ||
    draft.assignee_id ||
    (draft.title && draft.title.trim()) ||
    (draft.description && draft.description.trim()) ||
    (Array.isArray(draft.participants_ids) && draft.participants_ids.length > 0) ||
    draft.custom_due_date,
  )
}

export function loadNewTicketDraft(): NewTicketDraft | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null
  try {
    const draft = safeParse(window.sessionStorage.getItem(KEY))
    if (!draft || !hasNewTicketDraftContent(draft)) return null
    return {
      plant_id: typeof draft.plant_id === 'string' ? draft.plant_id : '',
      type_id: typeof draft.type_id === 'string' ? draft.type_id : '',
      assignee_id: typeof draft.assignee_id === 'string' ? draft.assignee_id : '',
      title: typeof draft.title === 'string' ? draft.title : '',
      description: typeof draft.description === 'string' ? draft.description : '',
      participants_ids: Array.isArray(draft.participants_ids)
        ? draft.participants_ids.filter((p) => typeof p === 'string')
        : [],
      custom_due_date: typeof draft.custom_due_date === 'string' ? draft.custom_due_date : '',
      savedAt: typeof draft.savedAt === 'number' ? draft.savedAt : 0,
    }
  } catch {
    return null
  }
}

export function saveNewTicketDraft(draft: Omit<NewTicketDraft, 'savedAt'>): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return
  try {
    if (!hasNewTicketDraftContent(draft)) {
      clearNewTicketDraft()
      return
    }
    const payload: NewTicketDraft = { ...draft, savedAt: Date.now() }
    window.sessionStorage.setItem(KEY, JSON.stringify(payload))
  } catch {
    // sessionStorage indisponível/cheio: rascunho best-effort, nunca quebra a tela.
  }
}

/** Remove o rascunho (fechamento legítimo / envio concluído). */
export function clearNewTicketDraft(): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return
  try {
    window.sessionStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
