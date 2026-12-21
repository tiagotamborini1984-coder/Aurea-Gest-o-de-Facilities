// Tela do editor do Aurea Vista Pro: canvas SVG com fundo por upload de
// imagem e/ou desenho de paredes, paleta de itens, toolbar. Toda a interação
// do ponteiro é UMA máquina de estados aqui (precedente do Vista atual); a
// camada de itens é pointer-events-none e o hit-test vive em vista-pro-geom.
// Paredes entram no hit-test: selecionar, excluir, editar comprimento e mover
// extremidades (a/b), com medida ao desenhar (live) e persistente no canvas.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { VistaProToolbar } from './VistaProToolbar'
import { VistaProPaleta } from './VistaProPaleta'
import { VistaProItemLayer } from './VistaProItemLayer'
import { VistaProWallLayer } from './VistaProWallLayer'
import { VistaProMeasureLabel } from './VistaProMeasureLabel'
import { VistaPro3D } from './VistaPro3D'
import { vistaProService, type VistaProPlanta } from './vista-pro-service'
import type { MaterialItem, MaterialPiso, MaterialParede } from './vista-pro-materiais'
import {
  criarItem,
  criarParede,
  formatarMedida,
  isKind,
  paredeComComprimento,
  snapValor,
  VISTA_PRO_DND_MIME,
  VISTA_PRO_GRID,
  type VistaProItem,
  type VistaProLayout,
  type VistaProWall,
} from './vista-pro-model'
import {
  alcaSobPonto,
  comprimentoParede,
  extremoParedeSobPonto,
  pontoDentroItem,
  pontoDentroParede,
  pontoPertoPonto,
  resizeItemAlca,
  rotacionarPonto,
  boundsItem,
  type HandleId,
} from './vista-pro-geom'

// --- máquina de estados do ponteiro ---
type Estado =
  | { kind: 'idle' }
  | { kind: 'arrastar'; id: string; dx: number; dy: number }
  | { kind: 'resize'; id: string; alca: HandleId }
  | { kind: 'rotacionar'; id: string; cx: number; cy: number }
  | { kind: 'parede' } // aguardando primeiro clique
  | { kind: 'parede-desenhando'; x1: number; y1: number }
  | { kind: 'mover-extremo'; paredeId: string; extremo: 'a' | 'b' }
  | { kind: 'pan'; sx: number; sy: number; px: number; py: number }

const ZOOM_MIN = 0.2
const ZOOM_MAX = 4

interface Props {
  planta: VistaProPlanta
  clientId: string
  podeEditar: boolean
  onVoltar: () => void
}

export function VistaProEditorPage({ planta, clientId, podeEditar, onVoltar }: Props) {
  const [layout, setLayout] = useState<VistaProLayout>(() => ({
    ...planta.layout,
    items: planta.layout.items,
    walls: planta.layout.walls,
    ...(planta.layout.piso ? { piso: planta.layout.piso } : {}),
    ...(planta.layout.parede ? { parede: planta.layout.parede } : {}),
    ...(planta.layout.fundo ? { fundo: planta.layout.fundo } : {}),
  }))
  const [fundoPath, setFundoPath] = useState<string | null>(planta.fundo_path)
  const [fundoUrl, setFundoUrl] = useState<string | null>(null)
  // seleção: item OU parede — um de cada vez
  const [selecionado, setSelecionado] = useState<string | null>(null)
  const [paredeSel, setParedeSel] = useState<string | null>(null)
  const [estado, setEstado] = useState<Estado>({ kind: 'idle' })
  const [snap, setSnap] = useState(true)
  const [espessura, setEspessura] = useState<number>(15)
  const [unidade, setUnidade] = useState<'m' | 'cm'>('m')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 40, y: 40 })
  const [salvando, setSalvando] = useState(false)
  const [sujo, setSujo] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [cursor, setCursor] = useState({ x: 0, y: 0 })
  const [ver3D, setVer3D] = useState(false)

  const svgRef = useRef<SVGSVGElement>(null)
  const fundoImgRef = useRef<HTMLImageElement | null>(null)

  // carrega a URL assinada do fundo salvo
  useEffect(() => {
    let ativo = true
    if (fundoPath) {
      vistaProService
        .urlFundo(fundoPath)
        .then((url) => ativo && setFundoUrl(url))
        .catch(() => ativo && setFundoUrl(null))
    } else {
      setFundoUrl(null)
    }
    return () => {
      ativo = false
    }
  }, [fundoPath])

  const paraMundo = useCallback(
    (clientX: number, clientY: number) => {
      const rect = svgRef.current?.getBoundingClientRect()
      if (!rect) return { x: 0, y: 0 }
      return { x: (clientX - rect.left - pan.x) / zoom, y: (clientY - rect.top - pan.y) / zoom }
    },
    [pan, zoom],
  )

  const setLayoutSujo = useCallback((l: VistaProLayout) => {
    setLayout(l)
    setSujo(true)
  }, [])

  // --- interações ---
  const iniciarArrastar = useCallback(
    (item: VistaProItem, mx: number, my: number) => {
      if (!podeEditar) return
      setSelecionado(item.id)
      setParedeSel(null)
      setEstado({ kind: 'arrastar', id: item.id, dx: mx - item.x, dy: my - item.y })
    },
    [podeEditar],
  )

  const aoPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!podeEditar) return
      const { x, y } = paraMundo(e.clientX, e.clientY)

      // botão do meio ou barra de espaço + shift: pan
      if (e.button === 1) {
        e.preventDefault()
        setEstado({ kind: 'pan', sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y })
        return
      }
      if (e.button !== 0) return

      // modo desenhar parede
      if (estado.kind === 'parede') {
        setEstado({ kind: 'parede-desenhando', x1: snapValor(x, snap), y1: snapValor(y, snap) })
        return
      }

      // hit-test: alça do selecionado → item → extremos da parede selecionada → parede
      const sel = layout.items.find((i) => i.id === selecionado)
      if (sel) {
        const raioAlca = 10 / zoom
        const alca = alcaSobPonto(x, y, sel, raioAlca)
        if (alca) {
          setEstado({ kind: 'resize', id: sel.id, alca })
          return
        }
        // alça de rotação: ponto acima do centro
        const { cx, cy, halfH } = boundsItem(sel)
        const topo = rotacionarPonto(cx, cy - halfH - 24 / zoom, cx, cy, sel.rot)
        if (pontoPertoPonto(x, y, topo.x, topo.y, 12 / zoom)) {
          setEstado({ kind: 'rotacionar', id: sel.id, cx, cy })
          return
        }
      }
      for (let i = layout.items.length - 1; i >= 0; i--) {
        const item = layout.items[i]
        if (pontoDentroItem(x, y, item)) {
          iniciarArrastar(item, x, y)
          return
        }
      }
      // extremos da parede selecionada: arrastar extremidade
      const ps = layout.walls.find((w) => w.id === paredeSel)
      if (ps) {
        const ext = extremoParedeSobPonto(x, y, ps, 14 / zoom)
        if (ext) {
          setEstado({ kind: 'mover-extremo', paredeId: ps.id, extremo: ext })
          return
        }
      }
      // parede: seleciona (não inicia pan)
      for (const w of layout.walls) {
        if (pontoDentroParede(x, y, w)) {
          setSelecionado(null)
          setParedeSel(w.id)
          setEstado({ kind: 'idle' })
          return
        }
      }
      setSelecionado(null)
      setParedeSel(null)
      setEstado({ kind: 'pan', sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y })
    },
    [
      podeEditar,
      paraMundo,
      estado.kind,
      snap,
      layout,
      selecionado,
      paredeSel,
      pan.x,
      pan.y,
      iniciarArrastar,
    ],
  )

  const aoPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const { x, y } = paraMundo(e.clientX, e.clientY)
      setCursor({ x: e.clientX, y: e.clientY })
      switch (estado.kind) {
        case 'pan':
          setPan({ x: estado.px + (e.clientX - estado.sx), y: estado.py + (e.clientY - estado.sy) })
          break
        case 'arrastar': {
          const nx = snapValor(x - estado.dx, snap)
          const ny = snapValor(y - estado.dy, snap)
          setLayoutSujo({
            ...layout,
            items: layout.items.map((i) => (i.id === estado.id ? { ...i, x: nx, y: ny } : i)),
          })
          break
        }
        case 'resize': {
          const item = layout.items.find((i) => i.id === estado.id)
          if (!item) break
          const redimensionado = resizeItemAlca(item, estado.alca, x, y)
          setLayoutSujo({
            ...layout,
            items: layout.items.map((i) =>
              i.id === estado.id
                ? {
                    ...redimensionado,
                    x: snapValor(redimensionado.x, snap),
                    y: snapValor(redimensionado.y, snap),
                  }
                : i,
            ),
          })
          break
        }
        case 'rotacionar': {
          const ang = (Math.atan2(y - estado.cy, x - estado.cx) * 180) / Math.PI + 90
          const norm = (((Math.round(ang / 5) * 5) % 360) + 360) % 360
          setLayoutSujo({
            ...layout,
            items: layout.items.map((i) => (i.id === estado.id ? { ...i, rot: norm } : i)),
          })
          break
        }
        case 'mover-extremo': {
          const v = snapValor(x, snap)
          setLayoutSujo({
            ...layout,
            walls: layout.walls.map((w) =>
              w.id === estado.paredeId
                ? estado.extremo === 'a'
                  ? { ...w, x1: v, y1: snapValor(y, snap) }
                  : { ...w, x2: v, y2: snapValor(y, snap) }
                : w,
            ),
          })
          break
        }
        default:
          break
      }
    },
    [estado, layout, snap, paraMundo, setLayoutSujo],
  )

  const aoPointerUp = useCallback(() => {
    if (estado.kind === 'parede-desenhando') {
      // permanece no modo parede para traçar a próxima parede encostada
      setEstado({ kind: 'parede' })
      return
    }
    setEstado({ kind: 'idle' })
  }, [estado.kind])

  const finalizarParede = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (estado.kind !== 'parede-desenhando' || !podeEditar) return
      const { x, y } = paraMundo(e.clientX, e.clientY)
      const x2 = snapValor(x, snap)
      const y2 = snapValor(y, snap)
      if (Math.hypot(x2 - estado.x1, y2 - estado.y1) < VISTA_PRO_GRID / 2) {
        setEstado({ kind: 'parede' })
        return
      }
      setLayoutSujo({
        ...layout,
        walls: [...layout.walls, criarParede(estado.x1, estado.y1, x2, y2, espessura)],
      })
      setEstado({ kind: 'parede' })
    },
    [estado, layout, snap, espessura, podeEditar, paraMundo, setLayoutSujo],
  )

  // --- drag & drop da paleta ---
  const aoDrop = useCallback(
    (e: React.DragEvent<SVGSVGElement>) => {
      e.preventDefault()
      const kind = e.dataTransfer.getData(VISTA_PRO_DND_MIME)
      if (!podeEditar || !isKind(kind)) return
      const { x, y } = paraMundo(e.clientX, e.clientY)
      const item = criarItem(kind, snapValor(x, snap), snapValor(y, snap))
      setLayoutSujo({ ...layout, items: [...layout.items, item] })
      setSelecionado(item.id)
    },
    [layout, podeEditar, snap, paraMundo, setLayoutSujo],
  )

  const aoDragOver = useCallback((e: React.DragEvent<SVGSVGElement>) => {
    if (e.dataTransfer.types.includes(VISTA_PRO_DND_MIME)) e.preventDefault()
  }, [])

  // --- zoom / teclado ---
  const rodaZoom = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      e.preventDefault()
      const fator = e.deltaY < 0 ? 1.1 : 1 / 1.1
      const rect = svgRef.current?.getBoundingClientRect()
      if (!rect) return
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      const novoZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom * fator))
      // manter o ponto sob o cursor fixo
      setPan({
        x: mx - ((mx - pan.x) * novoZoom) / zoom,
        y: my - ((my - pan.y) * novoZoom) / zoom,
      })
      setZoom(novoZoom)
    },
    [zoom, pan],
  )

  const excluirSelecionado = useCallback(() => {
    if (selecionado) {
      setLayoutSujo({ ...layout, items: layout.items.filter((i) => i.id !== selecionado) })
      setSelecionado(null)
      return
    }
    if (paredeSel) {
      // excluir parede NÃO apaga os itens
      setLayoutSujo({ ...layout, walls: layout.walls.filter((w) => w.id !== paredeSel) })
      setParedeSel(null)
    }
  }, [selecionado, paredeSel, layout, setLayoutSujo])

  useEffect(() => {
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const alvo = e.target as HTMLElement | null
        if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA')) return
        excluirSelecionado()
      }
      if (e.key === 'Escape') {
        setEstado({ kind: 'idle' })
        setSelecionado(null)
        setParedeSel(null)
      }
    }
    window.addEventListener('keydown', aoTecla)
    return () => window.removeEventListener('keydown', aoTecla)
  }, [excluirSelecionado])

  // centraliza/ajusta o fundo quando ele aparece
  useEffect(() => {
    if (!layout.fundo) return
    fundoImgRef.current = new Image()
    fundoImgRef.current.onload = () => {
      // escala padrão: 1cm/px se couber em 2000cm, senão escala para caber
      const larguraMundo = fundoImgRef.current?.naturalWidth ?? 800
      const escala = larguraMundo > 2000 ? 2000 / larguraMundo : 1
      setLayout((l) => ({ ...l, fundo: { ...l.fundo!, escala } }))
    }
    fundoImgRef.current.src = fundoUrl ?? ''
  }, [layout.fundo, fundoUrl])

  // --- salvar / descartar ---
  const salvar = useCallback(async () => {
    if (!podeEditar) return
    setSalvando(true)
    try {
      await vistaProService.salvar(planta.id, clientId, layout, fundoPath)
      setSujo(false)
    } finally {
      setSalvando(false)
    }
  }, [planta.id, clientId, layout, fundoPath, podeEditar])

  const descartar = useCallback(() => {
    setLayout({
      ...planta.layout,
      items: planta.layout.items,
      walls: planta.layout.walls,
      ...(planta.layout.piso ? { piso: planta.layout.piso } : {}),
      ...(planta.layout.parede ? { parede: planta.layout.parede } : {}),
      ...(planta.layout.fundo ? { fundo: planta.layout.fundo } : {}),
    })
    setFundoPath(planta.fundo_path)
    setSujo(false)
    setSelecionado(null)
    setParedeSel(null)
    setEstado({ kind: 'idle' })
  }, [planta])

  async function enviarFundo(file: File) {
    if (!podeEditar) return
    setEnviando(true)
    try {
      const path = await vistaProService.enviarFundo(clientId, file)
      const dim = await vistaProService.medirImagem(file)
      setFundoPath(path)
      setLayoutSujo({ ...layout, fundo: { w: dim.w, h: dim.h, escala: 1 } })
    } finally {
      setEnviando(false)
    }
  }

  const fundoEscala = layout.fundo?.escala ?? 1
  const fundoW = (layout.fundo?.w ?? 0) * fundoEscala
  const fundoH = (layout.fundo?.h ?? 0) * fundoEscala

  // parede sob edição: comprimento digitado na toolbar
  const paredeSelecionada = useMemo(
    () => layout.walls.find((w) => w.id === paredeSel) ?? null,
    [layout.walls, paredeSel],
  )
  const paredeSendoDesenhada = estado.kind === 'parede-desenhando'

  // medida ao desenhar: comprimento do preview em tempo real
  const previewParede = useMemo(() => {
    if (estado.kind !== 'parede-desenhando') return null
    return { x1: estado.x1, y1: estado.y1 }
  }, [estado])

  // --- ações de parede ---
  const alterarComprimentoParede = useCallback(
    (comprimento: number) => {
      if (!paredeSel) return
      setLayoutSujo({
        ...layout,
        walls: layout.walls.map((w) =>
          w.id === paredeSel ? paredeComComprimento(w, comprimento) : w,
        ),
      })
    },
    [paredeSel, layout, setLayoutSujo],
  )

  const excluirParedeSel = useCallback(() => {
    if (!paredeSel) return
    setLayoutSujo({ ...layout, walls: layout.walls.filter((w) => w.id !== paredeSel) })
    setParedeSel(null)
  }, [paredeSel, layout, setLayoutSujo])

  // material do item selecionado; null volta ao padrão da categoria
  const alterarMaterialItem = useCallback(
    (mat: MaterialItem | null) => {
      if (!selecionado) return
      setLayoutSujo({
        ...layout,
        items: layout.items.map((i) => {
          if (i.id !== selecionado) return i
          if (!mat) {
            const copia: VistaProItem = { ...i }
            delete copia.material
            return copia
          }
          return { ...i, material: mat }
        }),
      })
    },
    [selecionado, layout, setLayoutSujo],
  )

  // acabamentos: piso e paredes (aditivo no layout)
  const alterarAcabamentos = useCallback(
    (p: { piso: MaterialPiso; paredes: { material: MaterialParede; cor?: string } }) => {
      setLayoutSujo({
        ...layout,
        piso: { material: p.piso, cor: layout.piso?.cor },
        parede: { material: p.paredes.material, cor: p.paredes.cor },
      })
    },
    [layout, setLayoutSujo],
  )

  // cor do item selecionado (paleta + cor livre); null volta ao padrão da categoria
  const alterarCorItem = useCallback(
    (cor: string | null) => {
      if (!selecionado) return
      setLayoutSujo({
        ...layout,
        items: layout.items.map((i) =>
          i.id === selecionado
            ? cor
              ? { ...i, cor }
              : (() => {
                  const copia: VistaProItem = { ...i }
                  delete copia.cor
                  return copia
                })()
            : i,
        ),
      })
    },
    [selecionado, layout, setLayoutSujo],
  )

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col bg-slate-100">
      <VistaProToolbar
        nome={planta.nome}
        podeEditar={podeEditar}
        snap={snap}
        onSnap={setSnap}
        espessura={espessura}
        onEspessura={setEspessura}
        desenhando={estado.kind === 'parede' || estado.kind === 'parede-desenhando'}
        onDesenharParede={() =>
          setEstado(
            estado.kind === 'parede' || estado.kind === 'parede-desenhando'
              ? { kind: 'idle' }
              : { kind: 'parede' },
          )
        }
        zoom={zoom}
        onZoom={setZoom}
        onPanReset={() => setPan({ x: 40, y: 40 })}
        sujo={sujo}
        salvando={salvando}
        onSalvar={salvar}
        onDescartar={descartar}
        onVoltar={onVoltar}
        enviandoFundo={enviando}
        temFundo={!!fundoPath}
        onEnviarFundo={enviarFundo}
        onRemoverFundo={() => {
          setFundoPath(null)
          setLayoutSujo({ ...layout, fundo: undefined })
        }}
        unidade={unidade}
        onUnidade={setUnidade}
        paredeSelecionada={paredeSelecionada}
        comprimentoParede={paredeSelecionada ? comprimentoParede(paredeSelecionada) : 0}
        onComprimentoParede={alterarComprimentoParede}
        onExcluirParede={excluirParedeSel}
        temItens={layout.items.length > 0 || layout.walls.length > 0}
        onVer3D={() => setVer3D(true)}
        itemSelecionado={layout.items.find((i) => i.id === selecionado) ?? null}
        onCorItem={alterarCorItem}
        onMaterialItem={alterarMaterialItem}
        piso={layout.piso?.material ?? 'porcelanato_claro'}
        parede={layout.parede?.material ?? 'lisa'}
        corParede={layout.parede?.cor}
        onAcabamentos={alterarAcabamentos}
        podeAcabamentos={podeEditar}
      />
      <div className="flex min-h-0 flex-1">
        <VistaProPaleta disabled={!podeEditar} />
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <svg
            ref={svgRef}
            className="h-full w-full touch-none select-none"
            role="application"
            aria-label={`Editor da planta ${planta.nome}`}
            onPointerDown={aoPointerDown}
            onPointerMove={aoPointerMove}
            onPointerUp={(e) => {
              aoPointerUp()
              finalizarParede(e)
            }}
            onPointerLeave={() => setEstado((s) => (s.kind === 'pan' ? { kind: 'idle' } : s))}
            onWheel={rodaZoom}
            onDrop={aoDrop}
            onDragOver={aoDragOver}
            style={{
              cursor:
                estado.kind === 'parede' || estado.kind === 'parede-desenhando'
                  ? 'crosshair'
                  : 'default',
            }}
          >
            <defs>
              <pattern
                id="vp-grid"
                width={VISTA_PRO_GRID}
                height={VISTA_PRO_GRID}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${VISTA_PRO_GRID} 0 L 0 0 0 ${VISTA_PRO_GRID}`}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="0.5"
                />
              </pattern>
            </defs>
            <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
              <rect
                x={-5000}
                y={-5000}
                width={12000}
                height={12000}
                fill="url(#vp-grid)"
                pointerEvents="none"
              />
              {fundoUrl && layout.fundo && (
                <image
                  href={fundoUrl}
                  x={0}
                  y={0}
                  width={fundoW}
                  height={fundoH}
                  preserveAspectRatio="none"
                  pointerEvents="none"
                />
              )}
              <VistaProWallLayer
                walls={layout.walls}
                paredeSelecionada={paredeSel}
                unidade={unidade}
                zoom={zoom}
              />
              {/* preview da parede sendo desenhada + medida ao vivo */}
              {(() => {
                if (!previewParede) return null
                const cur = paraMundo(cursor.x, cursor.y)
                const x2 = snapValor(cur.x, snap)
                const y2 = snapValor(cur.y, snap)
                const live: VistaProWall = {
                  id: 'preview',
                  x1: previewParede.x1,
                  y1: previewParede.y1,
                  x2,
                  y2,
                  espessura,
                }
                return (
                  <g pointerEvents="none">
                    <line
                      x1={live.x1}
                      y1={live.y1}
                      x2={live.x2}
                      y2={live.y2}
                      stroke="#94a3b8"
                      strokeWidth={espessura}
                      strokeLinecap="square"
                      strokeDasharray="8 6"
                    />
                    <VistaProMeasureLabel
                      x1={live.x1}
                      y1={live.y1}
                      x2={live.x2}
                      y2={live.y2}
                      texto={formatarMedida(comprimentoParede(live), unidade)}
                      zoom={zoom}
                      destaque
                    />
                  </g>
                )
              })()}
              <VistaProItemLayer items={layout.items} />
              {/* contorno de seleção + alças do item */}
              {(() => {
                const sel = layout.items.find((i) => i.id === selecionado)
                if (!sel) return null
                const { cx, cy, halfW, halfH } = boundsItem(sel)
                return (
                  <g pointerEvents="none">
                    <rect
                      x={sel.x}
                      y={sel.y}
                      width={sel.w}
                      height={sel.h}
                      fill="none"
                      stroke="#1d4ed8"
                      strokeWidth={2 / zoom}
                      transform={`rotate(${sel.rot} ${cx} ${cy})`}
                    />
                    {(['nw', 'ne', 'se', 'sw'] as HandleId[]).map((h) => {
                      const hx = cx + (h.includes('e') ? halfW : -halfW)
                      const hy = cy + (h.includes('s') ? halfH : -halfH)
                      const p = rotacionarPonto(hx, hy, cx, cy, sel.rot)
                      return (
                        <rect
                          key={h}
                          x={p.x - 5 / zoom}
                          y={p.y - 5 / zoom}
                          width={10 / zoom}
                          height={10 / zoom}
                          className="fill-white"
                          stroke="#1d4ed8"
                          strokeWidth={2 / zoom}
                        />
                      )
                    })}
                    {/* alça de rotação */}
                    {(() => {
                      const topo = rotacionarPonto(cx, cy - halfH - 24 / zoom, cx, cy, sel.rot)
                      return (
                        <g>
                          <line
                            x1={cx}
                            y1={cy - halfH}
                            x2={topo.x}
                            y2={topo.y}
                            stroke="#1d4ed8"
                            strokeWidth={1.5 / zoom}
                          />
                          <circle
                            cx={topo.x}
                            cy={topo.y}
                            r={5 / zoom}
                            className="fill-white"
                            stroke="#1d4ed8"
                            strokeWidth={2 / zoom}
                          />
                        </g>
                      )
                    })()}
                  </g>
                )
              })()}
            </g>
          </svg>
          {sujo && (
            <span className="pointer-events-none absolute bottom-3 right-3 rounded bg-amber-100 px-2 py-1 text-xs text-amber-800">
              Alterações não salvas
            </span>
          )}
        </div>
      </div>
      {ver3D && <VistaPro3D layout={layout} onClose={() => setVer3D(false)} />}
    </div>
  )
}
