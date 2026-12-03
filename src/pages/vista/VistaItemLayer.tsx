import { useEffect, useRef } from 'react'
import type { VistaItem, VistaForma } from '@/services/vista-ambientes'
import { moverItem, redimensionarItem, rotacaoPorPonteiro } from './vista-editor-geom'

/**
 * Item posicionado sobre a foto do ambiente: arrastar (corpo), redimensionar
 * (handle do canto inferior direito) e girar (handle superior). Posições em
 * percentual da foto — a mesma camada serve para tela e impressão.
 */

export type DragMode = 'mover' | 'redimensionar' | 'girar' | null

interface VistaItemLayerProps {
  item: VistaItem
  selecionado: boolean
  fotoW: number
  fotoH: number
  onPointerDown: (e: React.PointerEvent, itemId: string, mode: Exclude<DragMode, null>) => void
}

export function VistaItemLayer({
  item,
  selecionado,
  fotoW,
  fotoH,
  onPointerDown,
}: VistaItemLayerProps) {
  const ref = useRef<HTMLDivElement>(null)

  // Foco acessível: setas movem o item selecionado, Shift+setas giram.
  useEffect(() => {
    if (!selecionado) return
    const el = ref.current
    if (!el) return
    el.focus({ preventScroll: true })
  }, [selecionado])

  const estiloCaixa: React.CSSProperties = {
    position: 'absolute',
    left: `${item.x}%`,
    top: `${item.y}%`,
    width: `${item.largura}%`,
    height: `${item.altura}%`,
    transform: `translate(-50%, -50%) rotate(${item.rotacao}deg)`,
  }

  const corpo = item.forma === 'circulo' ? 'rounded-full' : 'rounded-md'

  return (
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`${item.rotulo || item.tipo_item} (item do ambiente)`}
      style={estiloCaixa}
      className={`${corpo} border-2 cursor-move select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
        selecionado ? 'border-white ring-2 ring-white/70 z-10' : 'border-white/60'
      }`}
      onPointerDown={(e) => {
        e.stopPropagation()
        onPointerDown(e, item.id, 'mover')
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
      }}
    >
      {/* preenchimento semitransparente + rótulo sempre legível */}
      <div
        className={`w-full h-full ${corpo} opacity-60 flex items-center justify-center overflow-hidden`}
        style={{ backgroundColor: item.cor }}
      >
        <span className="text-[10px] font-semibold text-white leading-tight text-center px-1 line-clamp-2 drop-shadow">
          {item.rotulo}
        </span>
      </div>

      {selecionado && fotoW > 0 && (
        <>
          <span
            role="button"
            aria-label={`Girar ${item.rotulo || item.tipo_item}`}
            className="absolute -top-3 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white border-2 border-slate-700 cursor-grab touch-none"
            onPointerDown={(e) => {
              e.stopPropagation()
              onPointerDown(e, item.id, 'girar')
            }}
          />
          <span
            role="button"
            aria-label={`Redimensionar ${item.rotulo || item.tipo_item}`}
            className="absolute -bottom-2 -right-2 w-4 h-4 rounded-sm bg-white border-2 border-slate-700 cursor-nwse-resize touch-none"
            onPointerDown={(e) => {
              e.stopPropagation()
              onPointerDown(e, item.id, 'redimensionar')
            }}
          />
        </>
      )}
    </div>
  )
}

/** Utilitário usado pelo editor para aplicar o movimento durante o drag. */
export function aplicarDrag(
  item: VistaItem,
  mode: Exclude<DragMode, null>,
  startPointer: { x: number; y: number },
  curPointer: { x: number; y: number },
  startItem: VistaItem,
  fotoW: number,
  fotoH: number,
  fotoRect: DOMRect | null,
): Partial<VistaItem> {
  if (mode === 'mover') {
    const { x, y } = moverItem(
      startItem,
      curPointer.x - startPointer.x,
      curPointer.y - startPointer.y,
      fotoW,
      fotoH,
    )
    return { x, y }
  }
  if (mode === 'girar' && fotoRect) {
    return {
      rotacao: rotacaoPorPonteiro(
        startItem,
        curPointer.x - fotoRect.left,
        curPointer.y - fotoRect.top,
        fotoW,
        fotoH,
      ),
    }
  }
  // redimensionar: precisa do retângulo da foto para converter px → %
  if (fotoRect) {
    const px = ((curPointer.x - fotoRect.left) / fotoRect.width) * 100
    const py = ((curPointer.y - fotoRect.top) / fotoRect.height) * 100
    const { largura, altura } = redimensionarItem(startItem, px, py)
    return { largura, altura }
  }
  return {}
}
