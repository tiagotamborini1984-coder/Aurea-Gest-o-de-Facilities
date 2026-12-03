import type { VistaForma } from '@/services/vista-ambientes'

/**
 * Aurea Vista — geometria do editor (unidades em PERCENTUAL da imagem, 0–100).
 * Funções puras, cobertas por vista-editor.test.ts: conversão pixel→percentual
 * (drag), redimensionamento por canto (handle SE) e clamp na área da foto.
 */

export interface GeomItem {
  x: number
  y: number
  largura: number
  altura: number
  rotacao: number
  forma: VistaForma
}

export const clampPct = (v: number, min = 0, max = 100): number => Math.min(max, Math.max(min, v))

/**
 * Nova posição do item arrastado: o delta do ponteiro em pixels é convertido
 * para percentual pela escala da foto; limitado a manter o item dentro da foto.
 */
export function moverItem(
  item: GeomItem,
  deltaXpx: number,
  deltaYpx: number,
  fotoW: number,
  fotoH: number,
): { x: number; y: number } {
  if (fotoW <= 0 || fotoH <= 0) return { x: item.x, y: item.y }
  const dx = (deltaXpx / fotoW) * 100
  const dy = (deltaYpx / fotoH) * 100
  // Meia diagonal efetiva da caixa girada (aproximação conservadora do alcance)
  const rx = item.largura / 2
  const ry = item.altura / 2
  const rad = (item.rotacao * Math.PI) / 180
  const halfW = Math.abs(rx * Math.cos(rad)) + Math.abs(ry * Math.sin(rad))
  const halfH = Math.abs(rx * Math.sin(rad)) + Math.abs(ry * Math.cos(rad))
  const x = clampPct(item.x + dx, halfW, 100 - halfW)
  const y = clampPct(item.y + dy, halfH, 100 - halfH)
  return { x, y }
}

/**
 * Redimensionamento pelo canto sudeste: o ponteiro (em percentual) vira o novo
 * canto; mantém o canto noroeste fixo e garante tamanho mínimo.
 */
export function redimensionarItem(
  item: GeomItem,
  pointerXPct: number,
  pointerYPct: number,
): { largura: number; altura: number } {
  const MIN = 2 // % da imagem — menor que isso o item fica invisível
  const largura = clampPct(pointerXPct - item.x, MIN, 100 - item.x)
  const altura = clampPct(pointerYPct - item.y, MIN, 100 - item.y)
  return { largura, altura }
}

/**
 * Ângulo do item em relação ao centro, a partir da posição do ponteiro (px,
 * relativa ao retângulo da foto). Usado no handle de rotação.
 */
export function rotacaoPorPonteiro(
  item: GeomItem,
  pointerXPx: number,
  pointerYPx: number,
  fotoW: number,
  fotoH: number,
): number {
  if (fotoW <= 0 || fotoH <= 0) return item.rotacao
  const cx = (item.x / 100) * fotoW
  const cy = (item.y / 100) * fotoH
  const ang = (Math.atan2(pointerYPx - cy, pointerXPx - cx) * 180) / Math.PI
  // -90°: a rotação 0 significa "para cima" (handle no topo)
  const girado = ang + 90
  return Math.round(((girado % 360) + 360) % 360)
}
