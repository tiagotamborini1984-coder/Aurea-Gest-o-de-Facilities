import { useState, useEffect, useCallback, useRef } from 'react'
import { useAppStore } from '@/store/AppContext'
import {
  criarAmbiente,
  excluirAmbiente,
  garantirBiblioteca,
  listarAmbientes,
  type VistaAmbiente,
  type VistaItemBiblioteca,
} from '@/services/vista-ambientes'

/**
 * Dados do módulo Aurea Vista (beta): ambientes + biblioteca de itens,
 * escopados pelo client_id como no useMasterData (Master: seletor de empresa —
 * 'all' não é suportado aqui: a criação de ambiente exige empresa definida).
 */
export function useVistaData() {
  const { profile, selectedMasterClient, clients } = useAppStore()
  const [ambientes, setAmbientes] = useState<VistaAmbiente[]>([])
  const [biblioteca, setBiblioteca] = useState<VistaItemBiblioteca[]>([])
  const [loading, setLoading] = useState(true)

  const scopedClientId = useRef<string | null>(null)
  scopedClientId.current =
    profile?.role === 'Master'
      ? selectedMasterClient && selectedMasterClient !== 'all'
        ? selectedMasterClient
        : null
      : profile?.client_id || null

  const carregar = useCallback(async () => {
    if (!profile) return
    if (!scopedClientId.current) {
      setAmbientes([])
      setBiblioteca([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [ambs, bib] = await Promise.all([
        listarAmbientes(scopedClientId.current),
        garantirBiblioteca(scopedClientId.current, profile.id),
      ])
      setAmbientes(ambs)
      setBiblioteca(bib)
    } catch (e) {
      console.error('[vista] erro ao carregar ambientes:', e)
      setAmbientes([])
      setBiblioteca([])
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    carregar()
  }, [carregar, selectedMasterClient])

  const criar = useCallback(
    async (nome: string, plantId: string | null, foto: File): Promise<VistaAmbiente | null> => {
      if (!scopedClientId.current) {
        throw new Error('Selecione uma empresa antes de criar o ambiente.')
      }
      const criado = await criarAmbiente({
        client_id: scopedClientId.current,
        plant_id: plantId,
        nome,
        foto,
      })
      setAmbientes((prev) => [criado, ...prev])
      return criado
    },
    [],
  )

  const excluir = useCallback(async (id: string) => {
    await excluirAmbiente(id)
    setAmbientes((prev) => prev.filter((a) => a.id !== id))
  }, [])

  return {
    ambientes,
    biblioteca,
    setBiblioteca,
    loading,
    clientId: scopedClientId.current,
    companies: clients,
    criar,
    excluir,
    refetch: carregar,
  }
}
