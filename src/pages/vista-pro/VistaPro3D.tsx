// Visualização 3D do Aurea Vista Pro — projeção isométrica calculada em SVG,
// SEM dependências novas. Paredes extrudadas para cima (altura 280 cm) e itens
// como caixas coloridas por categoria. Rotação da câmera com slider + arrasto.
import { useMemo, useRef, useState } from 'react'
import { X, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import type { VistaProItem, VistaProLayout, VistaProWall } from './vista-pro-model'
import { catalogoPorKind, VISTA_PRO_COR_PAREDE } from './vista-pro-model'

const ALTURA_PAREDE = 280 // cm
const ALTURA_ITEM_PADRAO = 75 // cm

type P3 = [number, number, number]

interface Caixa {
  chave: string
  x: number
  y: number
  w: number
  d: number
  h: number
  cor: string
  rot: number
}

function caixasDoLayout(layout: VistaProLayout): Caixa[] {
  const out: Caixa[] = []
  for (const w of layout.walls) {
    const comp = Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
    if (comp < 1) continue
    const ang = (Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI
    out.push({
      chave: `w-${w.id}`,
      x: w.x1,
      y: w.y1,
      w: comp,
      d: w.espessura,
      h: ALTURA_PAREDE,
      cor: VISTA_PRO_COR_PAREDE,
      rot: ang,
    })
  }
  for (const it of layout.items) {
    const cat = catalogoPorKind(it.kind).categoria
    out.push({
      chave: `i-${it.id}`,
      x: it.x,
      y: it.y,
      w: it.w,
      d: it.h,
      h: alturaItem(it),
      cor: corPorCategoria(cat),
      rot: it.rot,
    })
  }
  return out
}

function alturaItem(it: VistaProItem): number {
  switch (it.kind) {
    case 'divisoria':
      return 180
    case 'armario':
    case 'estante':
    case 'geladeira':
      return 200
    case 'balcao':
    case 'pia_copa':
      return 110
    case 'porta':
    case 'porta_dupla':
    case 'janela':
      return it.kind === 'janela' ? 110 : 210
    case 'mesa':
    case 'estacao':
    case 'estacao_l':
    case 'mesa_reuniao':
      return 75
    case 'placa':
    case 'saida_emergencia':
      return 220
    default:
      return ALTURA_ITEM_PADRAO
  }
}

const CORES_CATEGORIA: Record<string, string> = {
  Aberturas: '#b45309',
  Escritório: '#3b82f6',
  Reunião: '#8b5cf6',
  Banheiro: '#06b6d4',
  Recepção: '#10b981',
  Copa: '#f59e0b',
  Armazenamento: '#64748b',
  Equipamentos: '#ec4899',
  Sinalização: '#ef4444',
  Outros: '#22c55e',
}

function corPorCategoria(cat: string): string {
  return CORES_CATEGORIA[cat] ?? '#94a3b8'
}

// projeção isométrica: mundo (x, y, z) -> tela
function projetar(
  p: P3,
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  offsetX: number,
  offsetY: number,
): [number, number] {
  const rad = (rot * Math.PI) / 180
  const dx = p[0] - centro.x
  const dy = p[1] - centro.y
  const rx = dx * Math.cos(rad) - dy * Math.sin(rad)
  const ry = dx * Math.sin(rad) + dy * Math.cos(rad)
  const telaX = rx * escala
  const telaY = ry * escala * 0.5 - p[2] * escala * 0.6
  return [telaX + offsetX, telaY + offsetY]
}

function poligono(
  pts: P3[],
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  offX: number,
  offY: number,
): string {
  return pts.map((p) => projetar(p, centro, escala, rot, offX, offY).join(',')).join(' ')
}

function escurecer(cor: string, fator: number): string {
  const m = cor.match(/^#([0-9a-f]{6})$/i)
  if (!m) return cor
  const n = parseInt(m[1], 16)
  const r = Math.round(((n >> 16) & 255) * fator)
  const g = Math.round(((n >> 8) & 255) * fator)
  const b = Math.round((n & 255) * fator)
  return `rgb(${r},${g},${b})`
}

interface VistaPro3DProps {
  layout: VistaProLayout
  onClose: () => void
}

// `unidade` recebida do editor e reservada para exibir medidas no 3D (futura
// iteração); hoje não altera a projeção.
export function VistaPro3D({ layout, onClose }: VistaPro3DProps) {
  const [rot, setRot] = useState(45)
  const arrastando = useRef<{ x: number; rot: number } | null>(null)
  const caixas = useMemo(() => caixasDoLayout(layout), [layout])

  const { centro, alcance } = useMemo(() => {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const c of caixas) {
      minX = Math.min(minX, c.x)
      maxX = Math.max(maxX, c.x + c.w)
      minY = Math.min(minY, c.y)
      maxY = Math.max(maxY, c.y + c.d)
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

  // para cada caixa desenha as 3 faces visíveis (topo + 2 laterais), ordenadas
  // por profundidade média (painter's algorithm)
  const faces = useMemo(() => {
    const rad = (rot * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const prof = (x: number, y: number) => (x - centro.x) * sin + (y - centro.y) * cos

    const todas: { pontos: string; cor: string; chave: string; profundidade: number }[] = []
    for (const c of caixas) {
      const rad2 = (c.rot * Math.PI) / 180
      const cos2 = Math.cos(rad2)
      const sin2 = Math.sin(rad2)
      // 4 cantos da base (rotacionados no plano do item)
      const cantos = [
        [0, 0],
        [c.w, 0],
        [c.w, c.d],
        [0, c.d],
      ].map(([lx, ly]) => [c.x + lx * cos2 - ly * sin2, c.y + lx * sin2 + ly * cos2])

      const face = (a: P3, b: P3, cc: P3, d: P3, cor: string) => {
        const profMed =
          (prof(a[0], a[1]) + prof(b[0], b[1]) + prof(cc[0], cc[1]) + prof(d[0], d[1])) / 4
        todas.push({
          pontos: poligono([a, b, cc, d], centro, escala, rot, OFF_X, OFF_Y),
          cor,
          chave: `${c.chave}-${cor}-${a.join()}`,
          profundidade: profMed,
        })
      }

      const A = [cantos[0][0], cantos[0][1], 0] as P3
      const B = [cantos[1][0], cantos[1][1], 0] as P3
      const C = [cantos[2][0], cantos[2][1], 0] as P3
      const D = [cantos[3][0], cantos[3][1], 0] as P3
      const A2 = [A[0], A[1], c.h] as P3
      const B2 = [B[0], B[1], c.h] as P3
      const C2 = [C[0], C[1], c.h] as P3
      const D2 = [D[0], D[1], c.h] as P3

      face(A2, B2, C2, D2, c.cor) // topo
      face(A, B, B2, A2, escurecer(c.cor, 0.7)) // lado 1
      face(B, C, C2, B2, escurecer(c.cor, 0.85)) // lado 2
      face(C, D, D2, C2, escurecer(c.cor, 0.75))
      face(D, A, A2, D2, escurecer(c.cor, 0.9))
    }
    return todas.sort((a, b) => a.profundidade - b.profundidade)
  }, [caixas, centro, escala, rot])

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100">
      <div className="flex items-center justify-between border-b bg-white px-4 py-2">
        <h2 className="text-sm font-semibold">Visualização 3D da planta</h2>
        <Button variant="ghost" size="icon" aria-label="Fechar visualização 3D" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div
        className="relative min-h-0 flex-1"
        onPointerDown={(e) => {
          arrastando.current = { x: e.clientX, rot }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!arrastando.current) return
          const dx = e.clientX - arrastando.current.x
          setRot(arrastando.current.rot + dx * 0.4)
        }}
        onPointerUp={() => (arrastando.current = null)}
      >
        <svg viewBox="0 0 800 560" className="h-full w-full cursor-grab active:cursor-grabbing">
          <ellipse
            cx={OFF_X}
            cy={OFF_Y}
            rx={alcance * escala * 0.7}
            ry={alcance * escala * 0.35}
            fill="#e2e8f0"
            opacity={0.6}
          />
          {faces.map((f, i) => (
            <polygon
              key={`${f.chave}-${i}`}
              points={f.pontos}
              fill={f.cor}
              stroke="#475569"
              strokeWidth={0.5}
              strokeOpacity={0.4}
            />
          ))}
        </svg>
        <div className="pointer-events-auto absolute bottom-4 left-1/2 flex w-72 -translate-x-1/2 items-center gap-3 rounded-lg border bg-white px-3 py-2 shadow">
          <RotateCw className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Slider
            value={[rot]}
            min={0}
            max={360}
            step={1}
            onValueChange={(v) => setRot(v[0])}
            aria-label="Rotação da câmera"
          />
          <span className="w-10 text-right text-xs tabular-nums">{Math.round(rot)}°</span>
        </div>
      </div>
      <p className="border-t bg-white px-4 py-1.5 text-center text-xs text-muted-foreground">
        Arraste a cena ou use o controle para girar a câmera · paredes em cinza claro, itens
        coloridos por categoria
      </p>
    </div>
  )
}
