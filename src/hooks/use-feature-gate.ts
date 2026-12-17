import { useEffect, useState } from 'react'
import { verificarFeatureCliente } from '@/lib/feature-gate'

// Estado compartilhado entre consumidores da mesma feature/cliente para
// evitar consultas duplicadas na mesma sessão (sidebar + páginas). O valor
// NÃO sobrevive a reload — trocar de empresa no seletor do Master reconsulta
// sempre.
const cacheSessao = new Map<string, boolean>()
const pendentes = new Map<string, Promise<boolean>>()

function chave(clientId: string, featureKey: string) {
  return `${featureKey}::${clientId}`
}

export function useFeatureGate(clientId: string | null, featureKey: string) {
  const [hasFeature, setHasFeature] = useState<boolean>(() =>
    clientId ? (cacheSessao.get(chave(clientId, featureKey)) ?? false) : false,
  )
  const [loading, setLoading] = useState(!!clientId)

  useEffect(() => {
    let ativo = true
    if (!clientId) {
      setHasFeature(false)
      setLoading(false)
      return
    }
    const k = chave(clientId, featureKey)
    const emCache = cacheSessao.get(k)
    if (emCache !== undefined) {
      setHasFeature(emCache)
      setLoading(false)
      return
    }
    setLoading(true)
    let promessa = pendentes.get(k)
    if (!promessa) {
      promessa = verificarFeatureCliente(clientId, featureKey)
        .then((ok) => {
          cacheSessao.set(k, ok)
          pendentes.delete(k)
          return ok
        })
        .catch(() => {
          pendentes.delete(k)
          return false
        })
      pendentes.set(k, promessa)
    }
    promessa.then((ok) => {
      if (!ativo) return
      setHasFeature(ok)
      setLoading(false)
    })
    return () => {
      ativo = false
    }
  }, [clientId, featureKey])

  return { hasFeature, loading }
}
