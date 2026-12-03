import { useCallback, useRef, useState } from 'react'
import type { VistaItem } from '@/services/vista-ambientes'

/**
 * Undo/redo do editor Aurea Vista: pilha de snapshots do layout (arrays de
 * itens). Cap de 50 entradas — o mais antigo cai fora. Ações que MUDAM o
 * layout chamam `registrar`; mudanças contínuas (drag) registram só no
 * pointerup, para não encher a pilha a cada pixel.
 */

const CAP = 50

export function useVistaHistorico(itensIniciais: VistaItem[]) {
  const [pilha, setPilha] = useState<VistaItem[][]>([itensIniciais])
  const [ponteiro, setPonteiro] = useState(0)
  const timeoutCommit = useRef<ReturnType<typeof setTimeout> | null>(null)

  const registrar = useCallback((snapshot: VistaItem[]) => {
    setPilha((prev) => {
      const corte = prev.slice(0, ponteiroRef.current + 1)
      corte.push([...snapshot])
      if (corte.length > CAP) corte.shift()
      return corte
    })
    setPonteiro((p) => Math.min(p + 1, CAP - 1))
  }, [])

  // ponteiro lido via ref para registrar não depender dele (mesma assinatura
  // de callback estável entre renders)
  const ponteiroRef = useRef(0)
  ponteiroRef.current = ponteiro

  /** Versão com debounce para mudanças contínuas (drag/resize/rotação). */
  const registrarDebounced = useCallback(
    (snapshot: VistaItem[], ms = 400) => {
      if (timeoutCommit.current) clearTimeout(timeoutCommit.current)
      timeoutCommit.current = setTimeout(() => {
        registrar(snapshot)
      }, ms)
    },
    [registrar],
  )

  const desfazer = useCallback((): VistaItem[] | null => {
    if (ponteiroRef.current <= 0) return null
    const novo = ponteiroRef.current - 1
    setPonteiro(novo)
    return [...(pilhaRef.current[novo] || [])]
  }, [])

  const refazer = useCallback((): VistaItem[] | null => {
    if (ponteiroRef.current >= pilhaRef.current.length - 1) return null
    const novo = ponteiroRef.current + 1
    setPonteiro(novo)
    return [...(pilhaRef.current[novo] || [])]
  }, [])

  const pilhaRef = useRef<VistaItem[][]>(pilha)
  pilhaRef.current = pilha

  const podeDesfazer = ponteiro > 0
  const podeRefazer = ponteiro < pilha.length - 1

  return { registrar, registrarDebounced, desfazer, refazer, podeDesfazer, podeRefazer }
}
