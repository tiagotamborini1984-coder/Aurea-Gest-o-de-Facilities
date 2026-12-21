// Visualização 3D do Aurea Vista Pro — projeção isométrica calculada em SVG,
// SEM dependências novas. Paredes extrudadas para cima e itens desenhados em
// PARTES (geometria em vista-pro-3d-partes, mesma convenção de mundo do 2D).
// Este componente só projeta e desenha: a MATEMÁTICA DA ÓRBITA vive em
// vista-pro-orbita e a APARÊNCIA (materiais, texturas, luz, sombras, PNG) em
// vista-pro-3d-render. Nenhuma normalização da câmera aqui (±540° sem salto).
import { useMemo, useRef, useState } from 'react'
import { X, RotateCw, MoveVertical, Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import type { VistaProLayout } from './vista-pro-model'
import { geometriaDoLayout, type Caixa } from './vista-pro-3d-partes'
import { corPiso, pisoDoLayout } from './vista-pro-materiais'
import {
  PadroesTextura,
  construirFaces,
  padraoPiso,
  poligonoPiso,
  poligonoSombra,
  exportarPng,
} from './vista-pro-3d-render'
import { ELEV_PADRAO, clampElevacao, fatorChao } from './vista-pro-orbita'

interface VistaPro3DProps {
  layout: VistaProLayout
  onClose: () => void
}

// Giro da câmera acumula até ±540° (pedido do Tiago): SEM normalização
// mod 360 — cruzar 360° não pode dar salto visual, a cena continua girando.
const ROT_MIN = -540
const ROT_MAX = 540
// ganho do arrasto: horizontal = azimute, vertical = elevação (graus/px)
const GANHO_ROT = 0.4
const GANHO_ELEV = 0.25

export function VistaPro3D({ layout, onClose }: VistaPro3DProps) {
  const [rot, setRot] = useState(45)
  const [elev, setElev] = useState(ELEV_PADRAO)
  const [render, setRender] = useState(false)
  const [exportando, setExportando] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const arrastando = useRef<{ x: number; y: number; rot: number; elev: number } | null>(null)

  const { caixas, vidros } = useMemo(() => geometriaDoLayout(layout), [layout])
  const piso = pisoDoLayout(layout)
  const elevC = clampElevacao(elev)

  // centro/alcance a partir dos cantos REAIS (já rotacionados) das caixas
  const { centro, alcance } = useMemo(() => {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const c of caixas) {
      for (const [x, y] of c.base) {
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
    }
    if (!Number.isFinite(minX)) return { centro: { x: 0, y: 0 }, alcance: 1000 }
    return {
      centro: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
      alcance: Math.max(maxX - minX, maxY - minY, 200),
    }
  }, [caixas])

  const escala = 320 / alcance
  const OFF_X = 400
  const OFF_Y = 330

  // faces ordenadas por profundidade (painter's algorithm): material por item
  // via aparencia(), texturas, iluminação Lambert por face e vidro translúcido;
  // no modo RENDERIZAR, luz mais rica + sombras + céu em degradê.
  const faces = useMemo(
    () => construirFaces(caixas, vidros, centro, escala, rot, elevC, OFF_X, OFF_Y, render),
    [caixas, vidros, centro, escala, rot, elevC, render],
  )

  // retângulo do piso: bounding box das paredes (ou das caixas, se não houver)
  const chao = useMemo(() => {
    const fontes = layout.walls.length
      ? layout.walls.map((w) => [w.x1, w.y1, w.x2, w.y2] as const)
      : caixas.flatMap((c: Caixa) => c.base.map(([x, y]) => [x, y, x, y] as const))
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const [x1, y1, x2, y2] of fontes) {
      minX = Math.min(minX, x1, x2)
      maxX = Math.max(maxX, x1, x2)
      minY = Math.min(minY, y1, y2)
      maxY = Math.max(maxY, y1, y2)
    }
    if (!Number.isFinite(minX)) return null
    const m = 30
    return { minX: minX - m, minY: minY - m, maxX: maxX + m, maxY: maxY + m }
  }, [layout.walls, caixas])

  const sombras = useMemo(
    () =>
      render
        ? caixas
            .filter((c) => c.tipo !== 'parede' && c.z0 < 10)
            .map((c) => poligonoSombra(c, centro, escala, rot, elevC, OFF_X, OFF_Y))
        : [],
    [render, caixas, centro, escala, rot, elevC],
  )

  const baixarPng = async () => {
    if (!svgRef.current) return
    setExportando(true)
    try {
      await exportarPng(svgRef.current)
    } finally {
      setExportando(false)
    }
  }
  // (sem lógica extra aqui: aparência 100% no módulo de render)

  return (
    // overlay sobre a área do editor, não sobre o shell (sidebar/cabeçalho
    // continuam acessíveis — h-[calc(100dvh-4rem)] espelha VistaProEditor)
    <div className="fixed bottom-0 left-0 right-0 top-14 z-40 flex flex-col bg-slate-100 lg:top-16">
      <div className="flex items-center justify-between border-b bg-white px-4 py-2">
        <h2 className="text-sm font-semibold">Visualização 3D da planta</h2>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span id="vp3d-render-label">Renderizar</span>
            <Switch
              checked={render}
              onCheckedChange={setRender}
              aria-labelledby="vp3d-render-label"
            />
          </label>
          <Button
            variant="outline"
            size="sm"
            onClick={baixarPng}
            disabled={exportando}
            aria-label="Baixar imagem PNG da cena 3D"
          >
            {exportando ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            PNG
          </Button>
          <Button variant="ghost" size="icon" aria-label="Fechar visualização 3D" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div
        className="relative min-h-0 flex-1"
        onPointerDown={(e) => {
          arrastando.current = { x: e.clientX, y: e.clientY, rot, elev }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!arrastando.current) return
          const d = arrastando.current
          // acumula além de 360° até ±540°, sem mod 360 (sem salto ao cruzar);
          // o arrasto VERTICAL inclina a câmera (elevação, clampada 10..85°)
          setRot(Math.min(ROT_MAX, Math.max(ROT_MIN, d.rot + (e.clientX - d.x) * GANHO_ROT)))
          setElev(clampElevacao(d.elev - (e.clientY - d.y) * GANHO_ELEV))
        }}
        onPointerUp={() => (arrastando.current = null)}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 800 560"
          className="h-full w-full cursor-grab active:cursor-grabbing"
        >
          <PadroesTextura />
          <rect x={0} y={0} width={800} height={560} fill={render ? 'url(#vp-ceu)' : '#f1f5f9'} />
          {chao && (
            <>
              <polygon
                points={poligonoPiso(
                  chao.minX,
                  chao.minY,
                  chao.maxX,
                  chao.maxY,
                  centro,
                  escala,
                  rot,
                  elevC,
                  OFF_X,
                  OFF_Y,
                )}
                fill={piso.cor ?? corPiso(piso.material)}
                fillOpacity={0.95}
              />
              <polygon
                points={poligonoPiso(
                  chao.minX,
                  chao.minY,
                  chao.maxX,
                  chao.maxY,
                  centro,
                  escala,
                  rot,
                  elevC,
                  OFF_X,
                  OFF_Y,
                )}
                fill={padraoPiso(piso.material)}
                fillOpacity={0.9}
              />
            </>
          )}
          {sombras.map((pts, i) => (
            <polygon
              key={`sombra-${i}`}
              points={pts}
              fill="rgba(15,23,42,0.22)"
              filter="url(#vp-blur)"
            />
          ))}
          {faces.map((f, i) => (
            <g key={`${f.chave}-${i}`}>
              <polygon
                points={f.pontos}
                fill={f.cor}
                fillOpacity={f.opacidade}
                stroke="#475569"
                strokeWidth={0.5}
                strokeOpacity={0.4}
              />
              {f.padrao && <polygon points={f.pontos} fill={f.padrao} fillOpacity={f.opacidade} />}
            </g>
          ))}
        </svg>
        <div className="pointer-events-auto absolute bottom-4 left-1/2 flex w-[28rem] -translate-x-1/2 items-center gap-2 rounded-lg border bg-white px-3 py-2 shadow">
          <RotateCw className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Slider
            value={[rot]}
            min={ROT_MIN}
            max={ROT_MAX}
            step={1}
            onValueChange={(v) => setRot(v[0])}
            aria-label="Rotação da câmera"
          />
          <span className="w-10 text-right text-xs tabular-nums">{Math.round(rot)}°</span>
          <MoveVertical className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Slider
            value={[elev]}
            min={10}
            max={85}
            step={1}
            onValueChange={(v) => setElev(clampElevacao(v[0]))}
            aria-label="Elevação da câmera"
          />
          <span className="w-10 text-right text-xs tabular-nums">{Math.round(elev)}°</span>
        </div>
      </div>
      <p className="border-t bg-white px-4 py-1.5 text-center text-xs text-muted-foreground">
        Arraste a cena para girar (horizontal) e inclinar (vertical) a câmera · materiais por item
        (madeira, alumínio, vidro, tecido, laca) · piso e paredes com acabamento do editor ·
        Renderizar: sombras + luz rica · PNG exporta a imagem
      </p>
    </div>
  )
}
