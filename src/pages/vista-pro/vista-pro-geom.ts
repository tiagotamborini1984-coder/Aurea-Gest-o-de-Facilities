// Geometria do editor Aurea Vista Pro: hit-test, bounds de seleção, alças de
// resize e utilidades de interação. Unidades do mundo: centímetros.
import { VISTA_PRO_MIN_TAM, type VistaProItem, type VistaProWall } from './vista-pro-model'

export type HandleId = 'nw' | 'ne' | 'se' | 'sw'

export function rotacionarPonto(
  x: number,
  y: number,
  cx: number,
  cy: number,
  graus: number,
): { x: number; y: number } {
  const r = (graus * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  const dx = x - cx
  const dy = y - cy
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
}

export function boundsItem(item: VistaProItem): {
  cx: number
  cy: number
  halfW: number
  halfH: number
} {
  return { cx: item.x + item.w / 2, cy: item.y + item.h / 2, halfW: item.w / 2, halfH: item.h / 2 }
}

/** O ponto (px, py) em coordenadas do mundo está dentro do item (com rotação)? */
export function pontoDentroItem(px: number, py: number, item: VistaProItem): boolean {
  const { cx, cy } = boundsItem(item)
  const p = rotacionarPonto(px, py, cx, cy, -item.rot)
  return Math.abs(p.x - cx) <= item.w / 2 && Math.abs(p.y - cy) <= item.h / 2
}

export function pontoDentroParede(px: number, py: number, w: VistaProWall): boolean {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const len2 = dx * dx + dy * dy
  if (len2 === 0) {
    return Math.hypot(px - w.x1, py - w.y1) <= w.espessura
  }
  let t = ((px - w.x1) * dx + (py - w.y1) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  const projX = w.x1 + t * dx
  const projY = w.y1 + t * dy
  return Math.hypot(px - projX, py - projY) <= w.espessura / 2 + 4
}

export function comprimentoParede(w: VistaProWall): number {
  return Math.hypot(w.x2 - w.x1, w.y2 - w.y1)
}

/** Ajusta a parede para o comprimento dado (cm), mantendo o ponto inicial fixo. */
export function paredeComComprimento(w: VistaProWall, comprimento: number): VistaProWall {
  const len = comprimentoParede(w)
  if (len <= 0 || comprimento <= 0) return w
  const f = comprimento / len
  return { ...w, x2: w.x1 + (w.x2 - w.x1) * f, y2: w.y1 + (w.y2 - w.y1) * f }
}

export function pontoPertoPonto(
  px: number,
  py: number,
  x: number,
  y: number,
  raio: number,
): boolean {
  return Math.hypot(px - x, py - y) <= raio
}

/** Ponto extremo (início/fim) da parede sob o ponto, com raio em unidades do mundo. */
export function extremoParedeSobPonto(
  px: number,
  py: number,
  w: VistaProWall,
  raioMundo: number,
): 'a' | 'b' | null {
  if (Math.hypot(px - w.x1, py - w.y1) <= raioMundo) return 'a'
  if (Math.hypot(px - w.x2, py - w.y2) <= raioMundo) return 'b'
  return null
}

/** Projeta o ponto no ponto médio da parede (para posicionar a etiqueta de medida). */
export function centroParede(w: VistaProWall): { x: number; y: number } {
  return { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 }
}

/** Deslocamento perpendicular à parede, na direção pedida, com comprimento dado. */
export function offsetPerpendicular(
  w: VistaProWall,
  dist: number,
  sinal: 1 | -1 = 1,
): { x: number; y: number } {
  const len = comprimentoParede(w) || 1
  const nx = -(w.y2 - w.y1) / len
  const ny = (w.x2 - w.x1) / len
  return { x: nx * dist * sinal, y: ny * dist * sinal }
}

/** Alça de resize sob o ponto, no espaço local do item. */
export function alcaSobPonto(
  px: number,
  py: number,
  item: VistaProItem,
  raioMundo: number,
): HandleId | null {
  const { cx, cy, halfW, halfH } = boundsItem(item)
  const local = rotacionarPonto(px, py, cx, cy, -item.rot)
  const lx = local.x - cx
  const ly = local.y - cy
  const cantos: [HandleId, number, number][] = [
    ['nw', -halfW, -halfH],
    ['ne', halfW, -halfH],
    ['se', halfW, halfH],
    ['sw', -halfW, halfH],
  ]
  for (const [id, hx, hy] of cantos) {
    if (Math.hypot(lx - hx, ly - hy) <= raioMundo) return id
  }
  return null
}

export type AcaoAlca = { kind: 'resize'; w: number; h: number; x: number; y: number }

/**
 * Resize a partir de uma alça, no espaço LOCAL do item (sem rotação). O novo
 * centro vem do arrasto do canto local; depois o centro volta ao mundo.
 */
export function resizeItemAlca(
  item: VistaProItem,
  alca: HandleId,
  mundoX: number,
  mundoY: number,
): VistaProItem {
  const { cx, cy } = boundsItem(item)
  const p = rotacionarPonto(mundoX, mundoY, cx, cy, -item.rot)
  let { x, y, w, h } = item
  let lx1 = x - cx
  let ly1 = y - cy
  let lx2 = x + w - cx
  let ly2 = y + h - cy
  if (alca.includes('w')) lx1 = p.x - cx
  if (alca.includes('e')) lx2 = p.x - cx
  if (alca.includes('n')) ly1 = p.y - cy
  if (alca.includes('s')) ly2 = p.y - cy
  const nw = Math.max(VISTA_PRO_MIN_TAM, Math.abs(lx2 - lx1))
  const nh = Math.max(VISTA_PRO_MIN_TAM, Math.abs(ly2 - ly1))
  // manter o canto oposto fixo quando um lado encolhe até o mínimo
  if (alca.includes('w')) lx1 = lx2 - nw
  if (alca.includes('e')) lx2 = lx1 + nw
  if (alca.includes('n')) ly1 = ly2 - nh
  if (alca.includes('s')) ly2 = ly1 + nh
  const novoCx = (lx1 + lx2) / 2
  const novoCy = (ly1 + ly2) / 2
  const centroMundo = rotacionarPonto(novoCx, novoCy, cx, cy, item.rot)
  return {
    ...item,
    w: nw,
    h: nh,
    x: centroMundo.x - nw / 2,
    y: centroMundo.y - nh / 2,
  }
}

export interface BBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function bboxDeTudo(items: VistaProItem[], walls: VistaProWall[]): BBox {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const pega = (x: number, y: number) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  for (const it of items) {
    const { cx, cy, halfW, halfH } = boundsItem(it)
    const r = Math.hypot(halfW, halfH)
    pega(cx - r, cy - r)
    pega(cx + r, cy + r)
  }
  for (const w of walls) {
    pega(Math.min(w.x1, w.x2) - w.espessura, Math.min(w.y1, w.y2) - w.espessura)
    pega(Math.max(w.x1, w.x2) + w.espessura, Math.max(w.y1, w.y2) + w.espessura)
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 800, maxY: 600 }
  return { minX, minY, maxX, maxY }
}
