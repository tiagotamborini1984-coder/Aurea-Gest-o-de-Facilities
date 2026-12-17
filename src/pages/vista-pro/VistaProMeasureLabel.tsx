// Etiqueta de medida das paredes: texto ao lado do segmento, tamanho constante
// em px de tela (usa 1/zoom). Destaque invertido para o preview ao desenhar.
export function VistaProMeasureLabel({
  x1,
  y1,
  x2,
  y2,
  texto,
  zoom,
  destaque,
}: {
  x1: number
  y1: number
  x2: number
  y2: number
  texto: string
  zoom: number
  destaque?: boolean
}) {
  const mx = (x1 + x2) / 2
  const my = (y1 + y2) / 2
  const len = Math.hypot(x2 - x1, y2 - y1) || 1
  // deslocamento perpendicular acima do segmento
  const nx = -(y2 - y1) / len
  const ny = (x2 - x1) / len
  const off = 18 / zoom
  const px = mx + nx * off
  const py = my + ny * off
  const tamanhoFonte = 13 / zoom
  return (
    <g transform={`translate(${px} ${py})`} pointerEvents="none">
      <rect
        x={-texto.length * tamanhoFonte * 0.3}
        y={-tamanhoFonte * 0.8}
        width={texto.length * tamanhoFonte * 0.6}
        height={tamanhoFonte * 1.6}
        rx={tamanhoFonte * 0.3}
        fill={destaque ? '#1d4ed8' : '#ffffff'}
        opacity={destaque ? 0.92 : 0.85}
        stroke={destaque ? 'none' : '#cbd5e1'}
        strokeWidth={1 / zoom}
      />
      <text
        y={tamanhoFonte * 0.35}
        textAnchor="middle"
        fontSize={tamanhoFonte}
        fontWeight={destaque ? 600 : 500}
        fill={destaque ? '#ffffff' : '#1e293b'}
        style={{ userSelect: 'none' }}
      >
        {texto}
      </text>
    </g>
  )
}
