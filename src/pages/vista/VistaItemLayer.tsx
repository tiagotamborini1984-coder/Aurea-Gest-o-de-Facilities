import { useEffect, useRef } from 'react'
import type { VistaItem } from '@/services/vista-ambientes'
import type { CantoHandle } from './vista-editor-geom'
import { posicaoAlcaGirar, posicaoCantoGirado } from './vista-editor-geom'

/**
 * Camada VISUAL de um item sobre a foto do ambiente. Não tem nenhum handler
 * de ponteiro: TODA a interação (seleção, mover, redimensionar, girar) é
 * decidida pela máquina de estados do ponteiro no VistaEditor via hit-test
 * em código (vista-editor-geom). As alças são elementos irmãos posicionados
 * nas MESMAS fórmulas que o hit-test usa (posicaoCantoGirado/posicaoAlcaGirar),
 * em coordenadas percentuais da FOTO — o que você vê é o que você pega.
 * Impressão usa `interativo=false` (sem alças, sem foco).
 */

interface VistaItemLayerProps {
  item: VistaItem
  selecionado: boolean
  interativo?: boolean
}

const ALG_CANTOS: CantoHandle[] = ['nw', 'ne', 'sw', 'se']

export function VistaItemLayer({ item, selecionado, interativo = true }: VistaItemLayerProps) {
  const ref = useRef<HTMLDivElement>(null)

  // Foco acessível: o editor trata o teclado (setas/Delete/Ctrl+D); o item só
  // recebe o foco visual para os atalhos de teclado terem contexto.
  useEffect(() => {
    if (!interativo || !selecionado) return
    ref.current?.focus({ preventScroll: true })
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

  return (
    <>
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
        className={`${corpo} border-2 select-none touch-none outline-none pointer-events-none ${
          selecionado ? 'border-white ring-2 ring-sky-400/90 z-10 shadow-lg' : 'border-white/60'
        } ${interativo && selecionado ? 'focus-visible:ring-2 focus-visible:ring-white/80' : ''}`}
        // Sem onPointerDown aqui de propósito: quem decide o que um clique faz
        // é o VistaEditor (hit-test em código). Nada de stopPropagation brigando
        // com handlers do canvas — um único lugar trata o ponteiro.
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
      </div>

      {/* Alças: irmãs da caixa, em coordenadas % da FOTO (idênticas ao hit-test).
          pointer-events-none — quem as interpreta é o editor. */}
      {interativo && selecionado && (
        <>
          <span
            aria-hidden="true"
            className="absolute z-20 w-4 h-4 rounded-full bg-white border-2 border-slate-700 pointer-events-none"
            style={{
              left: `${posicaoAlcaGirar(item).x}%`,
              top: `${posicaoAlcaGirar(item).y}%`,
              transform: 'translate(-50%, -50%)',
            }}
          />
          {ALG_CANTOS.map((canto) => {
            const pos = posicaoCantoGirado(item, canto)
            return (
              <span
                key={canto}
                aria-hidden="true"
                className="absolute z-20 w-3 h-3 rounded-sm bg-white border-2 border-slate-700 pointer-events-none"
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                  transform: 'translate(-50%, -50%)',
                }}
              />
            )
          })}
        </>
      )}
    </>
  )
}
