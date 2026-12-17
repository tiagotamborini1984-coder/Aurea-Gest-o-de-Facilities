// Camada visual das paredes do canvas do Vista Pro: segmento com espessura,
// medida persistente ao lado, extremidades arrastáveis (visual) quando a
// parede está selecionada. PURAMENTE VISUAL (pointer-events-none) — o hit-test
// vive em vista-pro-geom e a interação no editor (máquina de estados única).
import { comprimentoParede, centroParede } from './vista-pro-geom'
import { formatarMedida, type VistaProWall } from './vista-pro-model'
import { VistaProMeasureLabel } from './VistaProMeasureLabel'

interface Props {
  walls: VistaProWall[]
  paredeSelecionada: string | null
  unidade: 'm' | 'cm'
  zoom: number
}

export function VistaProWallLayer({ walls, paredeSelecionada, unidade, zoom }: Props) {
  return (
    <g className="pointer-events-none">
      {walls.map((w) => {
        const sel = w.id === paredeSelecionada
        const c = centroParede(w)
        return (
          <g key={w.id}>
            <line
              x1={w.x1}
              y1={w.y1}
              x2={w.x2}
              y2={w.y2}
              stroke={sel ? '#1d4ed8' : '#334155'}
              strokeWidth={w.espessura}
              strokeLinecap="square"
            />
            <VistaProMeasureLabel
              x1={w.x1}
              y1={w.y1}
              x2={w.x2}
              y2={w.y2}
              texto={formatarMedida(comprimentoParede(w), unidade)}
              zoom={zoom}
              destaque={sel}
            />
            {/* extremidades arrastáveis (visual) quando selecionada */}
            {sel && (
              <>
                {(
                  [
                    [w.x1, w.y1],
                    [w.x2, w.y2],
                  ] as const
                ).map(([x, y], i) => (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={6 / zoom}
                    className="fill-white"
                    stroke="#1d4ed8"
                    strokeWidth={2 / zoom}
                  />
                ))}
              </>
            )}
            {/* ponto de referência do centro (ajuda no hit-test do usuário) */}
            <circle cx={c.x} cy={c.y} r={0.1} fill="transparent" />
          </g>
        )
      })}
    </g>
  )
}
