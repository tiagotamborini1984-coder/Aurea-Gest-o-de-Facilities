import { supabase } from '@/lib/supabase/client'

// FASE 1 do Agente WhatsApp (infraestrutura inerte).
// Configuração por empresa, exclusive Master. Segredos NUNCA voltam em claro:
// a leitura passa pela edge function 'wa-admin', que descriptografa só em
// memória e devolve máscara ("••••1234"). A tabela client_whatsapp_config tem
// RLS só-Master; wa_message_log é Master/Admin (uso na fase 2).

export type AiProvider = 'openai' | 'gemini'

export type WhatsappConfig = {
  id: string
  client_id: string
  wa_phone_number_id: string | null
  wa_business_account_id: string | null
  // máscaras — o valor real nunca sai do backend
  wa_access_token_mask: string | null
  ai_provider: AiProvider | null
  ai_api_key_mask: string | null
  ai_model: string | null
  agent_code: string
  is_active: boolean
  has_wa_token: boolean
  has_ai_key: boolean
  created_at: string
  updated_at: string
}

export type SaveWhatsappConfigInput = {
  client_id: string
  wa_phone_number_id?: string | null
  wa_business_account_id?: string | null
  // token/chave só são enviados quando o usuário digita um novo (substituição);
  // string vazia = remover a credencial salva.
  wa_access_token?: string | null
  ai_provider?: AiProvider | null
  ai_api_key?: string | null
  ai_model?: string | null
  is_active?: boolean
}

function maskTail(value: string | null | undefined): string | null {
  if (!value) return null
  const tail = value.slice(-4)
  return `•••••••• ${tail}`
}

export const whatsappConfigService = {
  // URL completa do webhook que o cliente cadastra na conta Meta dele.
  webhookUrl(agentCode: string): string {
    return `${supabase.supabaseUrl}/functions/v1/wa-webhook/${encodeURIComponent(agentCode)}`
  },

  async listConfigs(): Promise<WhatsappConfig[]> {
    const { data, error } = await supabase.functions.invoke('wa-admin', { method: 'GET' })
    if (error) throw new Error(error.message)
    const rows = (data?.configs || []) as Record<string, unknown>[]
    return rows.map((r) => ({
      ...(r as unknown as WhatsappConfig),
      wa_access_token_mask: maskTail(r.wa_access_token_mask as string | null),
      ai_api_key_mask: maskTail(r.ai_api_key_mask as string | null),
    }))
  },

  async saveConfig(input: SaveWhatsappConfigInput): Promise<void> {
    const { data, error } = await supabase.functions.invoke('wa-admin', {
      method: 'POST',
      body: input,
    })
    if (error) throw new Error(data?.error || error.message)
    if (data?.error) throw new Error(data.error)
  },

  async setActive(clientId: string, isActive: boolean): Promise<void> {
    const { data, error } = await supabase.functions.invoke('wa-admin', {
      method: 'PATCH',
      body: { client_id: clientId, is_active: isActive },
    })
    if (error) throw new Error(data?.error || error.message)
    if (data?.error) throw new Error(data.error)
  },

  async regenerateAgentCode(clientId: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke('wa-admin', {
      method: 'POST',
      body: { client_id: clientId, regenerate_code: true },
    })
    if (error) throw new Error(data?.error || error.message)
    if (data?.error) throw new Error(data.error)
  },

  // Últimas mensagens registradas (auditoria da fase 1) — RLS Master/Admin.
  async listRecentMessages(limit = 20): Promise<
    {
      id: string
      client_id: string | null
      direction: string
      wa_from: string | null
      body: string | null
      status: string | null
      created_at: string
    }[]
  > {
    const { data, error } = await supabase
      .from('wa_message_log')
      .select('id, client_id, direction, wa_from, body, status, created_at')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw error
    return data || []
  },
}
