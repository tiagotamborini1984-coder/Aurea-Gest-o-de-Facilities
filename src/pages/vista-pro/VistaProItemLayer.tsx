// Camada visual dos itens do canvas do Vista Pro. PURAMENTE VISUAL:
// pointer-events-none — a interação toda passa pelo overlay de eventos do
// editor (máquina de estados única, precedent e do Vista atual).
import { VISTA_PRO_SHAPES } from './vista-pro-icons'
import type { VistaProItem } from './vista-pro-model'

interface Props {
  items: VistaProItem[]
}

export function VistaProItemLayer({ items }: Props) {
  return (
    <g className="pointer-events-none">
      {items.map((item) => {
        const Shape = VISTA_PRO_SHAPES[item.kind]
        return (
          <g
            key={item.id}
            transform={`rotate(${item.rot} ${item.x + item.w / 2} ${item.y + item.h / 2})`}
          >
            {item.kind !== 'divisoria' && (
              <rect
                x={item.x}
                y={item.y}
                width={item.w}
                height={item.h}
                rx={4}
                className="fill-white/70"
              />
            )}
            {Shape && (
              <foreignObject x={item.x} y={item.y} width={item.w} height={item.h}>
                <div className="flex h-full w-full items-center justify-center text-slate-600">
                  <Shape className="h-full w-full" />
                </div>
              </foreignObject>
            )}
            {!Shape && (
              <rect
                x={item.x}
                y={item.y}
                width={item.w}
                height={item.h}
                rx={4}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
              />
            )}
          </g>
        )
      })}
    </g>
  )
}
