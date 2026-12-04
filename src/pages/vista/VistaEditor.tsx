import { useEffect, useRef, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  criarUrlAssinada,
  listarItens,
  salvarItens,
  type VistaAmbiente,
  type VistaItem,
} from '@/services/vista-ambientes'
import type { VistaItemBiblioteca } from '@/services/vista-ambientes'
import { VistaItemLayer } from './VistaItemLayer'
import { VistaImpressao } from './VistaImpressao'
import { VistaToolbar, type ModoFerramenta } from './VistaToolbar'
import { useVistaHistorico } from './use-vista-historico'
import {
  aplicarSnap,
  clonarItens,
  enviarParaTras,
  modoPorAlca,
  moverItem,
  moverGrupo,
  pontoNoItemRotacionado,
  pontoNoLasso,
  redimensionarPorCanto,
  trazerParaFrente,
  clampPct,
  TOLERANCIA_HIT_PCT,
  type CantoHandle,
  type DragMode,
} from './vista-editor-geom'

/**
 * Editor do ambiente (beta Aurea Vista): foto de fundo + camada de itens
 * arrastáveis, com ferramentas de design — seleção múltipla, lasso, clonar,
 * apagar, alças de mover/redimensionar/girar, zoom/pan, grade com snap,
 * ordem z e undo/redo. Salva o layout inteiro (percentuais) no supabase.
 *
 * INTERAÇÃO: UMA ÚNICA máquina de estados do ponteiro, aqui no editor. Os
 * itens são camada visual (pointer-events-none) — no pointerdown do canvas o
 * editor decide via HIT-TEST EM CÓDIGO o que começa (arrastar item, alça,
 * pan, lasso ou limpar seleção). Sem handlers concorrentes no DOM.
 */

interface VistaEditorProps {
  ambiente: VistaAmbiente
  biblioteca: VistaItemBiblioteca[]
  plantaNome?: string | null
  onVoltar: () => void
  onSalvo?: () => void
}

const CORES = [
  '#dc2626',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0d9488',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#78716c',
  '#334155',
]

const novoIdLocal = (): string => `local-${Math.random().toString(36).slice(2)}`

const ZOOM_MIN = 0.5
const ZOOM_MAX = 4

/** Limiar (px) que separa um CLIQUE de um ARRASTE na seleção. */
const LIMIAR_CLIQUE_PX = 3
/** Alças têm ~10–12px de tela; tolerância de hit em px convertida depois. */
const TAM_ALCA_PX = 10

interface DragEstado {
  mode: Exclude<DragMode, null>
  id: string
  canto?: CantoHandle
  startPointer: { x: number; y: number }
  startItem: VistaItem
  /** Multiseleção: itens do grupo no momento do início do drag. */
  grupoInicio: VistaItem[]
  /** Alt+drag: soltou uma cópia — o clone nasce daqui. */
  clonando: boolean
  /** true quando o ponteiro já passou do limiar de clique (virou arraste). */
  moveu: boolean
}

interface PanEstado {
  startPointer: { x: number; y: number }
  startScroll: { x: number; y: number }
}

interface GestaoAtiva {
  tipo: 'drag' | 'pan' | 'lasso'
  /** id de um item clicado SEM arraste (clique puro → seleção no up). */
  cliqueId: string | null
  inicio: { x: number; y: number }
}

export function VistaEditor({
  ambiente,
  biblioteca,
  plantaNome = null,
  onVoltar,
  onSalvo,
}: VistaEditorProps) {
  const { toast } = useToast()
  const [itens, setItens] = useState<VistaItem[]>([])
  const [selecao, setSelecao] = useState<string[]>([])
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [sujo, setSujo] = useState(false)
  const fotoRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const [fotoDim, setFotoDim] = useState({ w: 0, h: 0 })
  const [previaAberta, setPreviaAberta] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const [modo, setModo] = useState<ModoFerramenta>('selecionar')
  const [zoom, setZoom] = useState(1)
  const [grade, setGrade] = useState(false)
  const [snapGrade, setSnapGrade] = useState(false)
  const [espacoPress, setEspacoPress] = useState(false)
  const [lasso, setLasso] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(
    null,
  )
  const [panAtivo, setPanAtivo] = useState(false)
  const [confirmarApagar, setConfirmarApagar] = useState(false)
  const [itemFocadoId, setItemFocadoId] = useState<string | null>(null)

  const historico = useVistaHistorico(itens)

  const dragRef = useRef<DragEstado | null>(null)
  const panRef = useRef<PanEstado | null>(null)
  const lassoRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  const gestaoRef = useRef<GestaoAtiva | null>(null)
  const itensRef = useRef<VistaItem[]>(itens)
  itensRef.current = itens
  const selecaoRef = useRef<string[]>(selecao)
  selecaoRef.current = selecao

  // Alterações do ambiente (troca de ambiente): zera seleção/histórico.
  useEffect(() => {
    let ativo = true
    criarUrlAssinada(ambiente.foto_path).then((url) => {
      if (ativo && url) setFotoUrl(url)
    })
    // Itens existentes: o layout salvo anteriormente volta ao reabrir o editor.
    listarItens(ambiente.id)
      .then((salvos) => {
        if (!ativo) return
        setItens(salvos)
        setSelecao([])
      })
      .catch((e) => console.error('[vista] erro ao carregar itens do ambiente:', e))
    return () => {
      ativo = false
    }
  }, [ambiente.id, ambiente.foto_path])

  // ------------------------- helpers de estado -------------------------
  const aplicarNovaLista = useCallback(
    (lista: VistaItem[], registrar = true) => {
      setItens(lista)
      itensRef.current = lista
      setSujo(true)
      if (registrar) historico.registrar(lista)
    },
    [historico],
  )

  const selecionarUnico = useCallback((id: string | null) => {
    setSelecao(id ? [id] : [])
    setItemFocadoId(id)
  }, [])

  // ------------------------- máquina de estados do ponteiro -------------------------
  /**
   * Ponto do evento convertido para percentual da foto (0–100 em cada eixo).
   */
  const pontoPct = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const rect = fotoRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    }
  }

  /** Pan ativo? Modo Mão, espaço pressionado ou botão do meio. */
  const querPan = useCallback(
    (e: { button: number; clientX: number; clientY: number; shiftKey?: boolean }) => {
      if (e.button === 1) return true
      if (modo === 'pan') return true
      if (espacoPress && e.button === 0) return true
      void e.clientX
      void e.clientY
      void e.shiftKey
      return false
    },
    [modo, espacoPress],
  )

  const iniciarPan = (e: React.PointerEvent) => {
    const viewport = viewportRef.current
    if (!viewport) return
    panRef.current = {
      startPointer: { x: e.clientX, y: e.clientY },
      startScroll: { x: viewport.scrollLeft, y: viewport.scrollTop },
    }
    setPanAtivo(true)
    gestaoRef.current = { tipo: 'pan', cliqueId: null, inicio: { x: e.clientX, y: e.clientY } }
  }

  const iniciarLasso = (e: React.PointerEvent) => {
    const p = pontoPct(e.clientX, e.clientY)
    if (!p) return
    lassoRef.current = { x1: p.x, y1: p.y, x2: p.x, y2: p.y }
    setLasso(lassoRef.current)
    gestaoRef.current = { tipo: 'lasso', cliqueId: null, inicio: { x: e.clientX, y: e.clientY } }
  }

  /**
   * Decisão ÚNICA do pointerdown (fase de captura no canvas — chega aqui antes
   * de qualquer coisa): pan → lasso → alça de item selecionado → corpo do item
   * (hit-test em código, do topo da pilha para baixo) → clique no vazio.
   */
  const canvasPointerDown = (e: React.PointerEvent) => {
    // Só botão esquerdo (e meio, para pan) participa; demais botões seguem.
    if (e.button !== 0 && e.button !== 1) return

    // 1) PAN: modo Mão, espaço pressionado ou botão do meio — tem prioridade
    //    mesmo começando sobre um móvel.
    if (querPan(e)) {
      if (e.button === 1) e.preventDefault() // evita autoscroll nativo duplicado
      iniciarPan(e)
      return
    }

    // 2) LASSO: contorno começa mesmo sobre um móvel.
    if (modo === 'lasso') {
      if (e.button !== 0) return
      iniciarLasso(e)
      return
    }

    if (modo !== 'selecionar') return

    const p = pontoPct(e.clientX, e.clientY)
    if (!p) return
    const rect = fotoRef.current?.getBoundingClientRect() ?? null
    const w = rect?.width || fotoDim.w
    const h = rect?.height || fotoDim.h
    // Tolerância da alça em % de cada eixo (alça ~10px de tela).
    const tol = {
      x: w > 0 ? (TAM_ALCA_PX / w) * 100 : TOLERANCIA_HIT_PCT * 1.5,
      y: h > 0 ? (TAM_ALCA_PX / h) * 100 : TOLERANCIA_HIT_PCT * 1.5,
    }

    // 3) ALÇA do item selecionado (girar/redimensionar) — testado antes do
    //    corpo para a alça na borda não virar drag de mover.
    const focado = itensRef.current.find((i) => i.id === itemFocadoId) ?? null
    if (focado && selecaoRef.current.includes(focado.id)) {
      const alca = modoPorAlca(focado, p.x, p.y, tol)
      if (alca) {
        comecarDrag(e, focado.id, alca.mode, alca.canto)
        return
      }
    }

    // 4) CORPO de um item — do topo da pilha (fim da lista) para baixo.
    for (let i = itensRef.current.length - 1; i >= 0; i--) {
      const item = itensRef.current[i]
      if (pontoNoItemRotacionado(item, p.x, p.y)) {
        comecarDrag(e, item.id, 'mover')
        return
      }
    }

    // 5) VAZIO no modo Selecionar: limpa a seleção.
    setSelecao([])
    setItemFocadoId(null)
  }

  const comecarDrag = useCallback(
    (e: React.PointerEvent, id: string, mode: Exclude<DragMode, null>, canto?: CantoHandle) => {
      const alvo = itensRef.current.find((i) => i.id === id)
      if (!alvo) return
      e.preventDefault()

      // Ctrl+click no corpo: adiciona/remove da multiseleção (clique puro).
      if (mode === 'mover' && (e.ctrlKey || e.metaKey)) {
        setSelecao((prev) => {
          if (prev.includes(id)) return prev.filter((x) => x !== id)
          return [...prev, id]
        })
        setItemFocadoId(id)
        gestaoRef.current = {
          tipo: 'drag',
          cliqueId: id,
          inicio: { x: e.clientX, y: e.clientY },
        }
        return
      }

      // Alt+drag no corpo: clona o item AGORA (nasce no ponto de soltura —
      // o clone é arrastado a partir da posição do original).
      if (mode === 'mover' && e.altKey) {
        const [clone] = clonarItens([alvo], novoIdLocal, 0)
        if (clone) {
          const novoItem = { ...clone, x: alvo.x, y: alvo.y }
          const novaLista = [...itensRef.current, novoItem]
          setItens(novaLista)
          itensRef.current = novaLista
          dragRef.current = {
            mode: 'mover',
            id: novoItem.id,
            startPointer: { x: e.clientX, y: e.clientY },
            startItem: novoItem,
            grupoInicio: [novoItem],
            clonando: true,
            moveu: false,
          }
          setSelecao([novoItem.id])
          setItemFocadoId(novoItem.id)
          setArrastando(true)
          setSujo(true)
        }
        return
      }

      const grupo =
        selecaoRef.current.includes(id) && selecaoRef.current.length > 1 ? selecaoRef.current : [id]
      if (!selecaoRef.current.includes(id)) selecionarUnico(id)

      dragRef.current = {
        mode,
        id,
        canto,
        startPointer: { x: e.clientX, y: e.clientY },
        startItem: { ...alvo },
        grupoInicio:
          mode === 'mover' && grupo.length > 1
            ? itensRef.current.filter((i) => grupo.includes(i.id)).map((i) => ({ ...i }))
            : [],
        clonando: false,
        moveu: false,
      }
      gestaoRef.current = { tipo: 'drag', cliqueId: null, inicio: { x: e.clientX, y: e.clientY } }
      setItemFocadoId(id)
      setArrastando(true)
    },
    [selecionarUnico],
  )

  // Listeners de janela (pointermove/up) enquanto HÁ um gesto ativo. O efeito
  // é rearmado por `arrastando` (drag) ou `panAtivo` (pan); o lasso usa os
  // handlers do próprio canvas.
  useEffect(() => {
    if (!arrastando) return
    const mover = (e: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      const rect = fotoRef.current?.getBoundingClientRect() ?? null
      const w = rect?.width || fotoDim.w
      const h = rect?.height || fotoDim.h
      if (!d.moveu) {
        const dist = Math.hypot(e.clientX - d.startPointer.x, e.clientY - d.startPointer.y)
        if (dist < LIMIAR_CLIQUE_PX) return
        d.moveu = true
      }
      if (d.mode === 'mover' && d.grupoInicio.length > 1) {
        const patches = moverGrupo(
          d.grupoInicio,
          e.clientX - d.startPointer.x,
          e.clientY - d.startPointer.y,
          w,
          h,
        )
        setItens((prev) =>
          prev.map((i) => {
            const idx = d.grupoInicio.findIndex((g) => g.id === i.id)
            if (idx < 0) return i
            const patch = patches[idx]
            return patch ? { ...i, ...patch } : i
          }),
        )
      } else {
        const patch = aplicarDragItem(d, e, w, h, rect)
        setItens((prev) => prev.map((i) => (i.id === d.id ? { ...i, ...patch } : i)))
      }
      setSujo(true)
    }
    const soltar = (e: PointerEvent) => {
      const d = dragRef.current
      if (d) {
        // Clique SEM arraste sobre um item: SELEÇÃO (o bug original — era aqui
        // que o clique se perdia entre handlers concorrentes).
        if (!d.moveu && d.mode === 'mover' && !e.altKey && d.id) {
          const jaSelecionado = selecaoRef.current.includes(d.id)
          if (!e.ctrlKey && !e.metaKey) {
            if (!jaSelecionado) selecionarUnico(d.id)
          }
          // clicou num item já selecionado: mantém a seleção atual
        }
        // snap no fim do drag (posição final aproxima da grade)
        if (d.moveu && snapGrade && d.mode === 'mover') {
          setItens((prev) =>
            prev.map((i) => {
              if (
                i.id === d.id ||
                (d.grupoInicio.length > 1 && d.grupoInicio.some((g) => g.id === i.id))
              ) {
                const s = aplicarSnap(i.x, i.y, 2.5)
                return { ...i, ...s }
              }
              return i
            }),
          )
        }
        // commit do movimento no histórico (1 entrada por drag)
        if (d.moveu) {
          setItens((listaAtual) => {
            historico.registrar(listaAtual)
            return listaAtual
          })
        }
      }
      dragRef.current = null
      gestaoRef.current = null
      setArrastando(false)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
    return () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
    }
  }, [arrastando, fotoDim.w, fotoDim.h, snapGrade, historico, selecionarUnico])

  // Wrap pequeno para o patch do drag de item único (usa refs, sem re-render extra).
  function aplicarDragItem(
    d: NonNullable<typeof dragRef.current>,
    e: PointerEvent,
    w: number,
    h: number,
    rect: DOMRect | null,
  ): Partial<VistaItem> {
    const manterProp = e.shiftKey
    if (d.mode === 'mover') {
      const s = snapGrade
        ? aplicarSnap(
            d.startItem.x + ((e.clientX - d.startPointer.x) / w) * 100,
            d.startItem.y + ((e.clientY - d.startPointer.y) / h) * 100,
            2.5,
          )
        : moverItem(d.startItem, e.clientX - d.startPointer.x, e.clientY - d.startPointer.y, w, h)
      return s
    }
    if (d.mode === 'girar' && rect) {
      const ang =
        (Math.atan2(
          e.clientY - rect.top - (d.startItem.y / 100) * h,
          e.clientX - rect.left - (d.startItem.x / 100) * w,
        ) *
          180) /
          Math.PI +
        90
      return { rotacao: Math.round(((ang % 360) + 360) % 360) }
    }
    // redimensionar por canto (canto oposto fixo, Shift preserva proporção)
    if (rect && d.canto) {
      const px = ((e.clientX - rect.left) / rect.width) * 100
      const py = ((e.clientY - rect.top) / rect.height) * 100
      const r = redimensionarPorCanto(d.startItem, d.canto, px, py, manterProp)
      return r ? { x: r.x, y: r.y, largura: r.largura, altura: r.altura } : {}
    }
    return {}
  }

  // Lasso: move/up no próprio canvas (o pointerdown capturou o gesto).
  useEffect(() => {
    if (!lasso) return
    const mover = (e: PointerEvent) => {
      if (!lassoRef.current) return
      const p = pontoPct(e.clientX, e.clientY)
      if (!p) return
      lassoRef.current = { ...lassoRef.current, x2: p.x, y2: p.y }
      setLasso(lassoRef.current)
    }
    const soltar = () => {
      const l = lassoRef.current
      lassoRef.current = null
      setLasso(null)
      if (!l) return
      const achados = itensRef.current.filter((i) => pontoNoLasso(i, l)).map((i) => i.id)
      setSelecao(achados)
      setItemFocadoId(achados[achados.length - 1] ?? null)
      gestaoRef.current = null
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
    return () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
    }
  }, [lasso !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  // Pan: listeners de janela enquanto o pan está ativo.
  useEffect(() => {
    if (!panAtivo) return
    const mover = (e: PointerEvent) => {
      const p = panRef.current
      const viewport = viewportRef.current
      if (!p || !viewport) return
      viewport.scrollLeft = p.startScroll.x - (e.clientX - p.startPointer.x)
      viewport.scrollTop = p.startScroll.y - (e.clientY - p.startPointer.y)
    }
    const soltar = () => {
      panRef.current = null
      setPanAtivo(false)
      gestaoRef.current = null
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
    return () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
    }
  }, [panAtivo])

  // ------------------------- zoom (roda do mouse) -------------------------
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z * (e.deltaY < 0 ? 1.1 : 0.9))))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const zoomAjustar = useCallback(() => setZoom(1), [])

  // ------------------------- ações: clone / delete / ordem z -------------------------
  const clonarSelecao = useCallback(() => {
    if (selecao.length === 0) return
    const alvos = itensRef.current.filter((i) => selecao.includes(i.id))
    if (alvos.length === 0) return
    const clones = clonarItens(alvos, novoIdLocal, 3)
    const novaLista = [...itensRef.current, ...clones]
    setItens(novaLista)
    itensRef.current = novaLista
    setSelecao(clones.map((c) => c.id))
    setItemFocadoId(clones[clones.length - 1]?.id ?? null)
    setSujo(true)
    historico.registrar(novaLista)
    toast({
      title: 'Itens clonados',
      description: `${clones.length} cópia${clones.length > 1 ? 's' : ''} criada${
        clones.length > 1 ? 's' : ''
      } (deslocada${clones.length > 1 ? 's' : ''} levemente).`,
    })
  }, [selecao, historico, toast])

  const apagarSelecao = useCallback(() => {
    if (selecao.length === 0) return
    if (selecao.length > 5) {
      setConfirmarApagar(true)
      return
    }
    const novaLista = itensRef.current.filter((i) => !selecao.includes(i.id))
    aplicarNovaLista(novaLista)
    setSelecao([])
    setItemFocadoId(null)
  }, [selecao, aplicarNovaLista])

  const confirmarApagarAgora = () => {
    const novaLista = itensRef.current.filter((i) => !selecao.includes(i.id))
    aplicarNovaLista(novaLista)
    setSelecao([])
    setItemFocadoId(null)
    setConfirmarApagar(false)
  }

  const trazerFrente = useCallback(() => {
    if (selecao.length === 0) return
    const novaOrdem = trazerParaFrente(
      selecao,
      itensRef.current.map((i) => i.id),
    )
    aplicarNovaLista(
      novaOrdem.map((id) => itensRef.current.find((i) => i.id === id)!) as VistaItem[],
    )
  }, [selecao, aplicarNovaLista])

  const enviarTras = useCallback(() => {
    if (selecao.length === 0) return
    const novaOrdem = enviarParaTras(
      selecao,
      itensRef.current.map((i) => i.id),
    )
    aplicarNovaLista(
      novaOrdem.map((id) => itensRef.current.find((i) => i.id === id)!) as VistaItem[],
    )
  }, [selecao, aplicarNovaLista])

  // ------------------------- propriedades do item selecionado -------------------------
  const atualizarSelecionado = useCallback(
    (
      patch: Partial<
        Pick<VistaItem, 'rotulo' | 'cor' | 'forma' | 'rotacao' | 'largura' | 'altura'>
      >,
    ) => {
      if (selecao.length === 0) return
      const novaLista = itensRef.current.map((i) =>
        selecao.includes(i.id) ? { ...i, ...patch } : i,
      )
      setItens(novaLista)
      itensRef.current = novaLista
      setSujo(true)
      historico.registrarDebounced(novaLista, 500)
    },
    [selecao, historico],
  )

  const adicionarDaBiblioteca = useCallback(
    (b: VistaItemBiblioteca) => {
      const novo: VistaItem = {
        id: novoIdLocal(),
        ambiente_id: ambiente.id,
        client_id: ambiente.client_id,
        tipo_item: b.tipo_item,
        rotulo: b.rotulo,
        cor: b.cor,
        forma: b.forma,
        x: 50,
        y: 50,
        largura: 8,
        altura: 8,
        rotacao: 0,
      }
      const novaLista = [...itensRef.current, novo]
      setItens(novaLista)
      itensRef.current = novaLista
      setSelecao([novo.id])
      setItemFocadoId(novo.id)
      setSujo(true)
      historico.registrar(novaLista)
    },
    [ambiente.id, ambiente.client_id, historico],
  )

  // ------------------------- undo / redo -------------------------
  const desfazer = useCallback(() => {
    const lista = historico.desfazer()
    if (lista) {
      setItens(lista)
      itensRef.current = lista
      setSujo(true)
    }
  }, [historico])

  const refazer = useCallback(() => {
    const lista = historico.refazer()
    if (lista) {
      setItens(lista)
      itensRef.current = lista
      setSujo(true)
    }
  }, [historico])

  // ------------------------- teclado -------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT')
        return
      const alvoEditavel = alvo.isContentEditable
      if (alvoEditavel) return

      // Undo/redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) refazer()
        else desfazer()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        refazer()
        return
      }
      // Clone
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        clonarSelecao()
        return
      }
      // Modos
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase()
        if (k === 'v') {
          setModo('selecionar')
          return
        }
        if (k === 'h') {
          setModo('pan')
          return
        }
        if (k === 'l') {
          setModo('lasso')
          return
        }
        if (k === 'escape') {
          setSelecao([])
          setItemFocadoId(null)
          return
        }
        if (k === 'd' && !e.ctrlKey && !e.metaKey) {
          clonarSelecao()
          return
        }
      }

      // Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selecao.length > 0) {
          e.preventDefault()
          apagarSelecao()
        }
        return
      }

      // Setas: nudge da seleção (Shift = passo maior)
      if (selecao.length === 0) return
      const passo = e.shiftKey ? 2 : 0.5
      const d = {
        ArrowLeft: [-passo, 0],
        ArrowRight: [passo, 0],
        ArrowUp: [0, -passo],
        ArrowDown: [0, passo],
      }[e.key]
      if (!d) return
      e.preventDefault()
      const novaLista = itensRef.current.map((i) => {
        if (!selecao.includes(i.id)) return i
        return {
          ...i,
          x: clampPct(i.x + (d[0] ?? 0)),
          y: clampPct(i.y + (d[1] ?? 0)),
        }
      })
      setItens(novaLista)
      itensRef.current = novaLista
      setSujo(true)
      historico.registrar(novaLista)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selecao, apagarSelecao, clonarSelecao, desfazer, refazer, historico])

  // Espaço pressionado ativa pan temporário (mesmo no modo selecionar).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement).matches?.('input, textarea, select')) {
        setEspacoPress(true)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setEspacoPress(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [])

  // ------------------------- salvar -------------------------
  const salvar = useCallback(async () => {
    setSalvando(true)
    try {
      await salvarItens(
        { id: ambiente.id, client_id: ambiente.client_id },
        itens.map(({ id: _id, ambiente_id: _a, client_id: _c, ...resto }) => resto),
      )
      setSujo(false)
      // Recarrega para os ids do servidor substituírem os ids locais
      // (simples e sem divergência).
      const recarregados = await listarItens(ambiente.id)
      if (recarregados.length > 0) setItens(recarregados)
      toast({ title: 'Layout salvo', description: `Ambiente “${ambiente.nome}” atualizado.` })
      onSalvo?.()
    } catch (e) {
      console.error('[vista] erro ao salvar layout:', e)
      toast({
        title: 'Erro ao salvar',
        description: 'Não foi possível salvar o layout. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }, [ambiente.id, ambiente.nome, itens, toast, onSalvo])

  const selecionado = itens.find((i) => i.id === itemFocadoId) || null
  const emPan = modo === 'pan' || espacoPress

  const cursorCanvas = emPan
    ? panAtivo
      ? 'cursor-grabbing'
      : 'cursor-grab'
    : modo === 'lasso'
      ? 'cursor-crosshair'
      : 'cursor-default'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onVoltar}>
          ← Voltar
        </Button>
        <h2 className="text-lg font-semibold">{ambiente.nome}</h2>
        {sujo && (
          <span className="text-xs text-amber-600 dark:text-amber-400">alterações não salvas</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {/* Abre a PRÉ-VISUALIZAÇÃO (VistaImpressao): só ela monta o
              .vista-print-root que o CSS de impressão sabe renderizar sozinho. */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreviaAberta(true)}
            disabled={salvando}
          >
            Imprimir / PDF
          </Button>
          <Button size="sm" onClick={salvar} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar layout'}
          </Button>
        </div>
      </div>

      <VistaToolbar
        modo={modo}
        onModo={setModo}
        qtdSelecionados={selecao.length}
        onClonar={clonarSelecao}
        onApagar={apagarSelecao}
        onTrazerFrente={trazerFrente}
        onEnviarTras={enviarTras}
        podeDesfazer={historico.podeDesfazer}
        podeRefazer={historico.podeRefazer}
        onDesfazer={desfazer}
        onRefazer={refazer}
        zoom={zoom}
        onZoom={(z) => setZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)))}
        onZoomAjustar={zoomAjustar}
        grade={grade}
        onGrade={setGrade}
        snapGrade={snapGrade}
        onSnapGrade={setSnapGrade}
      />

      {previaAberta && (
        <VistaImpressao
          fotoPath={ambiente.foto_path}
          nome={ambiente.nome}
          plantaNome={plantaNome}
          itens={itens}
          onFechar={() => setPreviaAberta(false)}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        {/* Viewport: rola quando o zoom>1; pan por arrasto/roda */}
        <div
          ref={viewportRef}
          className="relative overflow-auto rounded-lg border bg-slate-100 dark:bg-slate-900"
          style={{ maxHeight: '75dvh' }}
        >
          {/* Canvas: foto + itens (escala com o zoom) */}
          <div
            ref={fotoRef}
            className={`relative ${cursorCanvas} ${emPan ? 'select-none' : ''}`}
            style={{
              width: `${zoom * 100}%`,
              aspectRatio: fotoDim.w && fotoDim.h ? `${fotoDim.w} / ${fotoDim.h}` : '4 / 3',
              minWidth: '100%',
              backgroundImage: grade
                ? 'linear-gradient(to right, rgba(100,116,139,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(100,116,139,0.25) 1px, transparent 1px)'
                : undefined,
              backgroundSize: '2.5% 2.5%',
              touchAction: 'none',
            }}
            // ÚNICO lugar que trata o ponteiro (fase de captura: chega antes
            // de tudo, e os itens são pointer-events-none de qualquer forma).
            onPointerDown={canvasPointerDown}
          >
            {fotoUrl ? (
              <img
                src={fotoUrl}
                alt={`Foto do ambiente ${ambiente.nome}`}
                className="absolute inset-0 h-full w-full object-cover pointer-events-none"
                onLoad={(e) => {
                  const img = e.currentTarget
                  setFotoDim({ w: img.naturalWidth, h: img.naturalHeight })
                }}
                draggable={false}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                Carregando foto…
              </div>
            )}
            {itens.map((item) => (
              <VistaItemLayer key={item.id} item={item} selecionado={selecao.includes(item.id)} />
            ))}
            {lasso && (
              <div
                className="absolute border-2 border-sky-500 bg-sky-400/15 pointer-events-none"
                style={{
                  left: `${Math.min(lasso.x1, lasso.x2)}%`,
                  top: `${Math.min(lasso.y1, lasso.y2)}%`,
                  width: `${Math.abs(lasso.x2 - lasso.x1)}%`,
                  height: `${Math.abs(lasso.y2 - lasso.y1)}%`,
                }}
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        {/* Sidebar: biblioteca + propriedades */}
        <div className="space-y-4">
          <div className="rounded-lg border p-3 space-y-2">
            <h3 className="text-sm font-semibold">Biblioteca de itens</h3>
            <div className="flex flex-wrap gap-1.5">
              {biblioteca.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => adicionarDaBiblioteca(b)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:bg-accent"
                >
                  <span
                    className="h-3 w-3 rounded-full inline-block"
                    style={{ backgroundColor: b.cor }}
                    aria-hidden="true"
                  />
                  {b.rotulo}
                </button>
              ))}
            </div>
          </div>

          {selecionado && (
            <div className="rounded-lg border p-3 space-y-3">
              <h3 className="text-sm font-semibold">
                {selecao.length > 1
                  ? `Item principal (${selecao.length} selecionados)`
                  : 'Item selecionado'}
              </h3>
              <div className="space-y-1">
                <Label htmlFor="vista-rotulo">Rótulo</Label>
                <Input
                  id="vista-rotulo"
                  value={selecionado.rotulo}
                  onChange={(e) => atualizarSelecionado({ rotulo: e.target.value })}
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label>Cor</Label>
                <div className="flex flex-wrap gap-1.5">
                  {CORES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Cor ${c}`}
                      aria-pressed={selecionado.cor === c}
                      onClick={() => atualizarSelecionado({ cor: c })}
                      className={`h-6 w-6 rounded-full border-2 ${
                        selecionado.cor === c ? 'border-foreground' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="vista-forma">Forma</Label>
                <Select
                  value={selecionado.forma}
                  onValueChange={(v) => atualizarSelecionado({ forma: v as VistaItem['forma'] })}
                >
                  <SelectTrigger id="vista-forma">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="retangulo">Retângulo</SelectItem>
                    <SelectItem value="circulo">Círculo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="vista-rotacao">Rotação ({Math.round(selecionado.rotacao)}°)</Label>
                <Slider
                  id="vista-rotacao"
                  value={[selecionado.rotacao]}
                  min={0}
                  max={359}
                  step={1}
                  onValueChange={([v]) => atualizarSelecionado({ rotacao: v })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <div>
                  Tamanho: {Math.round(selecionado.largura)}% × {Math.round(selecionado.altura)}%
                </div>
                <div>
                  Posição: {Math.round(selecionado.x)}%, {Math.round(selecionado.y)}%
                </div>
              </div>
              <Button
                variant="destructive"
                size="sm"
                className="w-full"
                onClick={() => {
                  if (selecao.length > 5) setConfirmarApagar(true)
                  else apagarSelecao()
                }}
              >
                Remover {selecao.length > 1 ? `${selecao.length} itens` : 'item'}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Confirmação para apagar muitos itens */}
      <Dialog open={confirmarApagar} onOpenChange={setConfirmarApagar}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar {selecao.length} itens?</DialogTitle>
            <DialogDescription>
              Esta ação remove os itens selecionados do layout (pode ser desfeita com Ctrl+Z antes
              de salvar).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmarApagar(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={confirmarApagarAgora}>
              Apagar itens
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
