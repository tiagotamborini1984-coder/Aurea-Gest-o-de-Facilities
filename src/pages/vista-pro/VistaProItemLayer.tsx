// Camada visual dos itens do canvas do Vista Pro. PURAMENTE VISUAL:
// pointer-events-none — a interação toda passa pelo overlay de eventos do
// editor (máquina de estados única, precedentes do Vista atual).
// Aberturas (portas/janelas) têm render próprio: retângulo fino colorido
// posicionado sobre a parede, sem o fundo branco dos móveis.
import { corDoItem, isAbertura, type VistaProItem } from './vista-pro-model'
import { VISTA_PRO_SHAPES } from './vista-pro-icons'

interface Props {
  items: VistaProItem[]
}

export function VistaProItemLayer({ items }: Props) {
  return (
    <g className="pointer-events-none">
      {items.map((item) => {
        const Shape = VISTA_PRO_SHAPES[item.kind]
        const abertura = isAbertura(item.kind)
        const cor = corDoItem(item)
        return (
          <g
            key={item.id}
            transform={`rotate(${item.rot} ${item.x + item.w / 2} ${item.y + item.h / 2})`}
          >
            {abertura ? (
              // Abertura sobre a parede: retângulo colorido fino (clássico de
              // planta arquitetônica: porta com arco, janela com vidro).
              <>
                <rect
                  x={item.x}
                  y={item.y}
                  width={item.w}
                  height={item.h}
                  rx={2}
                  fill={item.cor ? `${item.cor}33` : '#fef3c7'}
                  stroke={item.cor ?? '#b45309'}
                  strokeWidth={2}
                />
                {Shape && (
                  <foreignObject x={item.x} y={item.y} width={item.w} height={item.h}>
                    <div className="flex h-full w-full items-center justify-center text-amber-700">
                      <Shape className="h-full w-full" />
                    </div>
                  </foreignObject>
                )}
              </>
            ) : (
              <>
                {item.kind !== 'divisoria' && (
                  <rect
                    x={item.x}
                    y={item.y}
                    width={item.w}
                    height={item.h}
                    rx={4}
                    className="fill-white/70"
                    style={item.cor ? { fill: `${item.cor}22` } : undefined}
                  />
                )}
                {Shape && (
                  <foreignObject x={item.x} y={item.y} width={item.w} height={item.h}>
                    <div
                      className="flex h-full w-full items-center justify-center text-slate-600"
                      style={item.cor ? { color: cor } : undefined}
                    >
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
              </>
            )}
          </g>
        )
      })}
    </g>
  )
}
