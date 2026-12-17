// Paleta de itens corporativos do Aurea Vista Pro, agrupada por categoria.
// Cada cartão da paleta é arrastável (HTML5 drag & drop) para o canvas.
import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { VISTA_PRO_CATALOGO, VISTA_PRO_DND_MIME } from './vista-pro-model'
import { VISTA_PRO_SHAPES } from './vista-pro-icons'

interface Props {
  className?: string
  disabled?: boolean
}

export function VistaProPaleta({ className, disabled }: Props) {
  const grupos = useMemo(() => {
    const mapa = new Map<string, typeof VISTA_PRO_CATALOGO>()
    for (const item of VISTA_PRO_CATALOGO) {
      const lista = mapa.get(item.categoria) ?? []
      lista.push(item)
      mapa.set(item.categoria, lista)
    }
    return Array.from(mapa.entries())
  }, [])

  return (
    <aside
      className={cn('flex w-56 shrink-0 flex-col overflow-y-auto border-r bg-white', className)}
    >
      <h2 className="sticky top-0 z-10 border-b bg-white px-3 py-2 text-sm font-semibold">Itens</h2>
      {grupos.map(([categoria, itens]) => (
        <section key={categoria} className="px-2 py-2">
          <h3 className="px-1 pb-1 text-xs font-medium text-muted-foreground">{categoria}</h3>
          <ul className="grid grid-cols-2 gap-1.5">
            {itens.map((item) => {
              const Shape = VISTA_PRO_SHAPES[item.kind]
              return (
                <li key={item.kind}>
                  <button
                    type="button"
                    disabled={disabled}
                    draggable={!disabled}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(VISTA_PRO_DND_MIME, item.kind)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    title={`${item.label} — arraste para a planta`}
                    className={cn(
                      'flex w-full cursor-grab flex-col items-center gap-1 rounded-md border border-transparent px-1 py-2 text-center text-[11px] leading-tight text-foreground',
                      'hover:border-brand-vividBlue/40 hover:bg-slate-50 active:cursor-grabbing',
                      'focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-vividBlue',
                      disabled && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    {Shape && <Shape className="h-8 w-8 text-slate-600" />}
                    <span>{item.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </aside>
  )
}
