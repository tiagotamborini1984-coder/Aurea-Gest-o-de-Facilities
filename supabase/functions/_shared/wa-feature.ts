// Gate da feature 'agente_whatsapp_base' (catálogo features/versões, v0.0.1926).
// Um cliente só tem o Agente WhatsApp se a versão contratada dele
// (clients.version_id) tiver a feature vinculada em version_features.
// Cliente sem versão vinculada (version_id null = base comum) NÃO tem o agente.
// Usada pela service role — não depende de RLS.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const WA_FEATURE_KEY = 'agente_whatsapp_base'

export async function clientHasWaFeature(
  supabase: SupabaseClient,
  clientId: string,
): Promise<boolean> {
  const { data: clientRow, error } = await supabase
    .from('clients')
    .select('version_id')
    .eq('id', clientId)
    .maybeSingle()
  if (error || !clientRow?.version_id) return false

  const { data: rows, error: vfError } = await supabase
    .from('version_features')
    .select('version_id, system_features!inner(feature_key)')
    .eq('version_id', clientRow.version_id)
  if (vfError || !rows) return false

  return rows.some((r: Record<string, any>) => r?.system_features?.feature_key === WA_FEATURE_KEY)
}

// Mapa client_id → feature ativa, para TODOS os clientes (tela Master mostra
// o aviso por linha). Uma consulta na tabela de vínculos com filtro pela feature.
export async function waFeatureStatusByClient(
  supabase: SupabaseClient,
): Promise<Record<string, boolean>> {
  const [{ data: allClients, error: clientsError }, { data: vfRows, error: vfError }] =
    await Promise.all([
      supabase.from('clients').select('id, version_id'),
      supabase
        .from('version_features')
        .select('version_id, system_features!inner(feature_key)')
        .eq('system_features.feature_key', WA_FEATURE_KEY),
    ])
  if (clientsError || vfError) return {}

  const versionsWithFeature = new Set((vfRows ?? []).map((r: Record<string, any>) => r.version_id))
  const status: Record<string, boolean> = {}
  for (const c of (allClients ?? []) as Record<string, any>[]) {
    status[c.id] = Boolean(c.version_id) && versionsWithFeature.has(c.version_id)
  }
  return status
}
