import { useAppStore } from '@/store/AppContext'
import { useFeatureGate } from '@/hooks/use-feature-gate'
import { VISTA_PRO_FEATURE_KEY } from './vista-pro-model'

// Gate do Aurea Vista Pro. Usuário de cliente: feature resolvida da versão
// contratada (clients.version_id → version_features → system_features), pelo
// hook compartilhado com o sidebar (RPC client_has_feature com fallback de
// consulta direta — use-feature-gate.ts). Master: precisa escolher uma
// empresa no seletor do topo (clientId); no modo "todas" não há cliente
// único para checar, então a página cai no aviso de selecionar empresa.
export function useVistaProAccess() {
  const { profile, selectedMasterClient } = useAppStore()
  const role = profile?.role
  const isMaster = role === 'Master'
  const profileClientId = profile?.client_id ?? null
  const clientId = isMaster
    ? selectedMasterClient && selectedMasterClient !== 'all'
      ? selectedMasterClient
      : null
    : profileClientId

  const { hasFeature, loading } = useFeatureGate(clientId, VISTA_PRO_FEATURE_KEY)

  return {
    loading,
    isMaster,
    clientId,
    hasFeature,
    allowed: isMaster ? !!clientId : hasFeature,
  }
}
