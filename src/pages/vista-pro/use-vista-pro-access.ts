import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useAppStore } from '@/store/AppContext'
import { VISTA_PRO_FEATURE_KEY } from './vista-pro-model'

// Gate do Aurea Vista Pro. Usuário de cliente: a função client_has_feature
// resolve clients.version_id → version_features → system_features no banco.
// Master: precisa escolher uma empresa no seletor do topo (clientId).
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

  const [hasFeature, setHasFeature] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let ativo = true
    if (!role) return
    if (isMaster && !clientId) {
      setHasFeature(false)
      setLoading(false)
      return
    }
    setLoading(true)
    ;(supabase as any)
      .rpc('client_has_feature', {
        p_feature_key: VISTA_PRO_FEATURE_KEY,
        p_client_id: clientId,
      })
      .then(({ data, error }: { data: unknown; error: { message: string } | null }) => {
        if (!ativo) return
        if (error) console.error(`Erro ao verificar feature: ${error.message}`)
        setHasFeature(!error && data === true)
        setLoading(false)
      })
    return () => {
      ativo = false
    }
  }, [role, isMaster, clientId])

  return {
    loading,
    isMaster,
    clientId,
    hasFeature,
    allowed: isMaster ? !!clientId : hasFeature,
  }
}
