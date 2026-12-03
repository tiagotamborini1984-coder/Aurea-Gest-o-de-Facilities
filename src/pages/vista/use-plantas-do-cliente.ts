import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'

/**
 * Plantas do cliente selecionado, para vincular ao ambiente (opcional).
 * Sem client_id (Master sem empresa escolhida), devolve lista vazia.
 */
export function usePlantasDoCliente(clientId: string | null) {
  const [plantas, setPlantas] = useState<{ id: string; nome: string }[]>([])

  useEffect(() => {
    if (!clientId) {
      setPlantas([])
      return
    }
    let ativo = true
    supabase
      .from('plants')
      .select('id, name')
      .eq('client_id', clientId)
      .order('name')
      .then(({ data, error }) => {
        if (!ativo) return
        if (error) {
          console.error('[vista] erro ao carregar plantas:', error)
          return
        }
        setPlantas(
          (data || []).map((p) => ({
            id: p.id,
            nome: p.name,
          })),
        )
      })
    return () => {
      ativo = false
    }
  }, [clientId])

  return plantas
}
