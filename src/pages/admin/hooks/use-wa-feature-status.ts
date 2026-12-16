// Gate da feature 'agente_whatsapp_base' na tela /admin/agente-whatsapp.
// Status vem da edge function wa-admin (GET), campo feature_status:
// mapa client_id → boolean (versão contratada inclui a feature?).
import { useCallback, useEffect, useState } from 'react'
import { whatsappConfigService } from '@/services/whatsapp-config'

export function useWaFeatureStatus() {
  const [featureStatus, setFeatureStatus] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    try {
      setFeatureStatus(await whatsappConfigService.getFeatureStatus())
    } catch {
      // Falha ao obter status: bloqueia o toggle (falso = sem feature),
      // defesa no sentido seguro — o Master verá o aviso.
      setFeatureStatus({})
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const hasFeature = useCallback(
    (clientId: string) => featureStatus[clientId] === true,
    [featureStatus],
  )

  return { hasFeature, reload: load }
}
