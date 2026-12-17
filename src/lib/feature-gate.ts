import { supabase } from '@/lib/supabase/client'

// Verificação de feature do catálogo (arquitetura features/versões):
// clients.version_id → version_features → system_features.
//
// Primeiro tenta a RPC client_has_feature (mesma função usada pelo banco).
// Se ela falhar (erro de rede/PostgREST) ou responder fora do esperado, cai
// para uma consulta direta com o mesmo critério — o gate não pode negar
// acesso nem ficar "sem acesso" por um erro passageiro e silencioso.
export async function verificarFeatureCliente(
  clientId: string,
  featureKey: string,
): Promise<boolean> {
  const { data, error } = await (supabase as any).rpc('client_has_feature', {
    p_feature_key: featureKey,
    p_client_id: clientId,
  })
  if (!error && typeof data === 'boolean') return data
  if (error) {
    console.error(`client_has_feature falhou (${error.message}); tentando consulta direta`)
  }

  const { data: rows, error: errDireta } = await (supabase as any)
    .from('clients')
    .select('id, version_features!inner(feature_id, system_features!inner(feature_key))')
    .eq('id', clientId)
    .eq('version_features.system_features.feature_key', featureKey)
    .limit(1)
  if (errDireta) {
    console.error(`Consulta direta de feature falhou: ${errDireta.message}`)
    return false
  }
  return Array.isArray(rows) && rows.length > 0
}
