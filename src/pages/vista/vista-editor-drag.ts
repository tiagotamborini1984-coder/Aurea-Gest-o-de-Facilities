import type { VistaItem } from '@/services/vista-ambientes'
import {
  moverItem,
  redimensionarItem,
  redimensionarPorCanto,
  rotacaoPorPonteiro,
} from './vista-editor-geom'
import type { CantoHandle } from './vista-editor-geom'
import type { DragMode } from './VistaItemLayer'

/**
 * Utilitário usado pelo editor para aplicar o movimento durante o drag
 * (mover / redimensionar por canto / girar), convertido px → percentual.
 */
export function aplicarDrag(
  item: VistaItem,
  mode: Exclude<DragMode, null>,
  startPointer: { x: number; y: number },
  curPointer: { x: number; y: number },
  startItem: VistaItem,
  fotoW: number,
  fotoH: number,
  fotoRect: DOMRect | null,
  canto?: CantoHandle,
  manterProporcao?: boolean,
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
    if (canto) {
      const r = redimensionarPorCanto(startItem, canto, px, py, manterProporcao ?? false)
      return r ? { x: r.x, y: r.y, largura: r.largura, altura: r.altura } : {}
    }
    const { largura, altura } = redimensionarItem(startItem, px, py)
    return { largura, altura }
  }
  return {}
}
