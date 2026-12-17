// Visualização 3D do Aurea Vista Pro — projeção isométrica calculada em SVG,
// SEM dependências novas. Paredes extrudadas para cima (altura 280 cm) e itens
// desenhados em PARTES, cada tipo com forma própria (porta = folhas finas,
// mesa = tampo + pés, janela = vidro translúcido...).
//
// A GEOMETRIA DAS PARTES vive em vista-pro-3d-partes, na MESMA convenção de
// mundo do editor 2D: parede = faixa centrada no eixo do segmento (como o
// <line strokeWidth> do 2D) e item/partes rotacionadas em torno do CENTRO (como
// o rotate(rot cx cy) do 2D). Assim, o que está sobre a parede no 2D aparece
// inserido na parede no 3D, e a posição relativa aos vizinhos é preservada.
// Este componente só projeta (mundo -> tela) e desenha.
import { useMemo, useRef, useState } from 'react'
import { X, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import type { VistaProLayout } from './vista-pro-model'
import { geometriaDoLayout, escurecer, type P3 } from './vista-pro-3d-partes'

// projeção isométrica ÚNICA: mundo (x, y, z) -> tela. Usada por paredes e itens.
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

interface VistaPro3DProps {
  layout: VistaProLayout
  onClose: () => void
}

// uma face desenhada (caixa sólida ou vidro)
interface Face {
  pontos: string
  cor: string
  chave: string
  profundidade: number
  opacidade: number
}

// Giro da câmera acumula até ±540° (pedido do Tiago): SEM normalização
// mod 360 — cruzar 360° não pode dar salto visual, a cena continua girando.
const ROT_MIN = -540
const ROT_MAX = 540

export function VistaPro3D({ layout, onClose }: VistaPro3DProps) {
  const [rot, setRot] = useState(45)
  const arrastando = useRef<{ x: number; rot: number } | null>(null)
  const { caixas, vidros } = useMemo(() => geometriaDoLayout(layout), [layout])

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

  // para cada caixa/vidro desenha o topo + as 4 laterais, ordenadas por
  // profundidade média (painter's algorithm)
  const faces = useMemo(() => {
    const rad = (rot * Math.PI) / 180
    const sin = Math.sin(rad)
    const cos = Math.cos(rad)
    const prof = (x: number, y: number) => (x - centro.x) * sin + (y - centro.y) * cos

    const todas: Face[] = []
    const face = (
      chave: string,
      base: [number, number][],
      z0: number,
      h: number,
      cor: string,
      opacidade: number,
    ) => {
      const A = [base[0][0], base[0][1], z0] as P3
      const B = [base[1][0], base[1][1], z0] as P3
      const C = [base[2][0], base[2][1], z0] as P3
      const D = [base[3][0], base[3][1], z0] as P3
      const A2 = [A[0], A[1], z0 + h] as P3
      const B2 = [B[0], B[1], z0 + h] as P3
      const C2 = [C[0], C[1], z0 + h] as P3
      const D2 = [D[0], D[1], z0 + h] as P3
      const profMed =
        (prof(A[0], A[1]) + prof(B[0], B[1]) + prof(C[0], C[1]) + prof(D[0], D[1])) / 4
      const empurra = (pts: P3[], c: string) =>
        todas.push({
          pontos: poligono(pts, centro, escala, rot, OFF_X, OFF_Y),
          cor: c,
          chave: `${chave}-${c}-${A.join()}`,
          profundidade: profMed,
          opacidade,
        })
      empurra([A2, B2, C2, D2], cor) // topo
      empurra([A, B, B2, A2], escurecer(cor, 0.7)) // lado 1
      empurra([B, C, C2, B2], escurecer(cor, 0.85)) // lado 2
      empurra([C, D, D2, C2], escurecer(cor, 0.75)) // lado 3
      empurra([D, A, A2, D2], escurecer(cor, 0.9)) // lado 4
    }

    for (const c of caixas) face(c.chave, c.base, c.z0, c.h, c.cor, 1)
    for (const v of vidros) face(v.chave, v.base, v.z0, v.h, '#bae6fd', 0.35)
    return todas.sort((a, b) => a.profundidade - b.profundidade)
  }, [caixas, vidros, centro, escala, rot])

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
          // acumula além de 360° até ±540°, sem mod 360 (sem salto ao cruzar)
          setRot(Math.min(ROT_MAX, Math.max(ROT_MIN, arrastando.current.rot + dx * 0.4)))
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
              fillOpacity={f.opacidade}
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
            min={ROT_MIN}
            max={ROT_MAX}
            step={1}
            onValueChange={(v) => setRot(v[0])}
            aria-label="Rotação da câmera"
          />
          <span className="w-10 text-right text-xs tabular-nums">{Math.round(rot)}°</span>
        </div>
      </div>
      <p className="border-t bg-white px-4 py-1.5 text-center text-xs text-muted-foreground">
        Arraste a cena ou use o controle para girar a câmera · janelas e box em vidro translúcido ·
        itens com formas próprias e cores do editor
      </p>
    </div>
  )
}
