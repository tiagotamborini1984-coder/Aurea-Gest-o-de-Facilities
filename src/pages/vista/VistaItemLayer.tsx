import { useEffect, useRef } from 'react'
import type { VistaItem } from '@/services/vista-ambientes'
import type { CantoHandle } from './vista-editor-geom'

/**
 * Item posicionado sobre a foto do ambiente: arrastar (corpo), redimensionar
 * (4 alças de canto) e girar (alça superior). Posições em percentual da foto —
 * a mesma camada serve para tela e impressão (impressão: `interativo=false`).
 */

export type DragMode = 'mover' | 'redimensionar' | 'girar' | null

interface VistaItemLayerProps {
  item: VistaItem
  selecionado: boolean
  fotoW: number
  fotoH: number
  interativo?: boolean
  onPointerDown?: (
    e: React.PointerEvent,
    itemId: string,
    mode: Exclude<DragMode, null>,
    canto?: CantoHandle,
  ) => void
}

const CURSOR_POR_CANTO: Record<CantoHandle, string> = {
  nw: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  se: 'nwse-resize',
}

export function VistaItemLayer({
  item,
  selecionado,
  fotoW,
  fotoH,
  interativo = true,
  onPointerDown,
}: VistaItemLayerProps) {
  const ref = useRef<HTMLDivElement>(null)

  // Foco acessível: setas movem o item selecionado, Shift+setas giram.
  useEffect(() => {
    if (!interativo || !selecionado) return
    const el = ref.current
    if (!el) return
    el.focus({ preventScroll: true })
  }, [interativo, selecionado])

  const estiloCaixa: React.CSSProperties = {
    position: 'absolute',
    left: `${item.x}%`,
    top: `${item.y}%`,
    width: `${item.largura}%`,
    height: `${item.altura}%`,
    transform: `translate(-50%, -50%) rotate(${item.rotacao}deg)`,
  }

  const corpo = item.forma === 'circulo' ? 'rounded-full' : 'rounded-md'

  const aoPressionar = (
    e: React.PointerEvent,
    mode: Exclude<DragMode, null>,
    canto?: CantoHandle,
  ) => {
    if (!interativo || !onPointerDown) return
    e.stopPropagation()
    e.preventDefault()
    onPointerDown(e, item.id, mode, canto)
  }

  return (
    <div
      ref={ref}
      role={interativo ? 'button' : undefined}
      tabIndex={interativo && selecionado ? 0 : undefined}
      aria-label={
        interativo
          ? `${item.rotulo || item.tipo_item} (item do ambiente)`
          : item.rotulo || item.tipo_item
      }
      style={estiloCaixa}
      className={`${corpo} border-2 select-none touch-none outline-none ${
        interativo ? 'cursor-move' : ''
      } ${
        selecionado ? 'border-white ring-2 ring-sky-400/90 z-10 shadow-lg' : 'border-white/60'
      } ${interativo && selecionado ? 'focus-visible:ring-2 focus-visible:ring-white/80' : ''}`}
      // Corpo em FASE DE CAPTURA: o clique no móvel chega ao handler do item
      // ANTES de qualquer tratamento do canvas (pan/lasso também usam captura
      // lá), sem depender de stopPropagation em fase de bolha — assim clicar
      // num item SEMPRE o seleciona no modo Selecionar.
      onPointerDownCapture={
        interativo
          ? (e) => {
              // Alças (girar/redimensionar) são filhas e se tratam sozinhas:
              // aqui só o corpo do item (target === raiz).
              if (e.target !== e.currentTarget) return
              aoPressionar(e, 'mover')
            }
          : undefined
      }
      // SEM stopPropagation no keydown: o item focado (selecionado) precisa
      // deixar Delete/Ctrl+D/setas chegarem ao handler de teclado do editor
      // (escutado no window) — stopPropagation aqui engolia TODOS os atalhos
      // com um item selecionado.
    >
      {/* preenchimento semitransparente + rótulo sempre legível */}
      <div
        className={`w-full h-full ${corpo} opacity-60 flex items-center justify-center overflow-hidden pointer-events-none`}
        style={{ backgroundColor: item.cor }}
      >
        <span className="text-[10px] font-semibold text-white leading-tight text-center px-1 line-clamp-2 drop-shadow pointer-events-none">
          {item.rotulo}
        </span>
      </div>

      {interativo && selecionado && fotoW > 0 && (
        <>
          <span
            role="button"
            aria-label={`Girar ${item.rotulo || item.tipo_item}`}
            className="absolute -top-3 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white border-2 border-slate-700 cursor-grab touch-none"
            onPointerDown={(e) => aoPressionar(e, 'girar')}
          />
          {(['nw', 'ne', 'sw', 'se'] as CantoHandle[]).map((canto) => (
            <span
              key={canto}
              role="button"
              aria-label={`Redimensionar ${item.rotulo || item.tipo_item} (${canto})`}
              className={`absolute w-3 h-3 rounded-sm bg-white border-2 border-slate-700 touch-none ${
                canto === 'nw'
                  ? '-top-1.5 -left-1.5'
                  : canto === 'ne'
                    ? '-top-1.5 -right-1.5'
                    : canto === 'sw'
                      ? '-bottom-1.5 -left-1.5'
                      : '-bottom-1.5 -right-1.5'
              }`}
              style={{ cursor: CURSOR_POR_CANTO[canto] }}
              onPointerDown={(e) => aoPressionar(e, 'redimensionar', canto)}
            />
          ))}
        </>
      )}
    </div>
  )
}
