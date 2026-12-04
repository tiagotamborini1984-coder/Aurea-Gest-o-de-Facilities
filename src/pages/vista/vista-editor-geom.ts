import type { VistaForma } from '@/services/vista-ambientes'

export type DragMode = 'mover' | 'redimensionar' | 'girar' | null

/**
 * Aurea Vista — geometria do editor (unidades em PERCENTUAL da imagem, 0–100).
 * Funções puras, cobertas por vista-editor.test.ts: conversão pixel→percentual
 * (drag), redimensionamento por canto, lasso (ponto dentro do retângulo),
 * snapping, rotação e ordem z.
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
 * Tolerância do hit-test em percentual da foto: cliques a até ~0.8% (borda)
 * da caixa do item também pegam — item pequeno continua clicável.
 */
export const TOLERANCIA_HIT_PCT = 0.8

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

// ---------------------------------------------------------------------------
// Design tools (v2): multiseleção, lasso, handles de canto, snap, z-order
// ---------------------------------------------------------------------------

/** Metade da diagonal da caixa girada (alcance real do item na foto). */
function meiaDiagonal(item: GeomItem): { hw: number; hh: number } {
  const rx = item.largura / 2
  const ry = item.altura / 2
  const rad = (item.rotacao * Math.PI) / 180
  return {
    hw: Math.abs(rx * Math.cos(rad)) + Math.abs(ry * Math.sin(rad)),
    hh: Math.abs(rx * Math.sin(rad)) + Math.abs(ry * Math.cos(rad)),
  }
}

/**
 * Ponto (em percentual) dentro do retângulo do lasso? Testa a caixa não
 * girada: o lasso de região compara centro do item contra o retângulo de
 * seleção, comportamento padrão de ferramentas de desenho.
 */
export function pontoNoLasso(
  item: Pick<GeomItem, 'x' | 'y'>,
  lasso: { x1: number; y1: number; x2: number; y2: number },
): boolean {
  const x1 = Math.min(lasso.x1, lasso.x2)
  const x2 = Math.max(lasso.x1, lasso.x2)
  const y1 = Math.min(lasso.y1, lasso.y2)
  const y2 = Math.max(lasso.y1, lasso.y2)
  return item.x >= x1 && item.x <= x2 && item.y >= y1 && item.y <= y2
}

/**
 * Snapping para grade: aproxima x/y de múltiplos do passo (percentual).
 * Passo 0 desativa. Retorna novas coordenadas do centro.
 */
export function aplicarSnap(x: number, y: number, passo: number): { x: number; y: number } {
  if (passo <= 0) return { x, y }
  return {
    x: Math.round(x / passo) * passo,
    y: Math.round(y / passo) * passo,
  }
}

/** Snap de tamanho (largura/altura) para múltiplos do passo, respeitando o mínimo. */
export function aplicarSnapTamanho(
  largura: number,
  altura: number,
  passo: number,
  min = 2,
): { largura: number; altura: number } {
  if (passo <= 0) return { largura, altura }
  return {
    largura: Math.max(min, Math.round(largura / passo) * passo),
    altura: Math.max(min, Math.round(altura / passo) * passo),
  }
}

/**
 * Delta de rotação acumulado a partir de dois ângulos absolutos do ponteiro
 * (mantém o item girando de onde estava, sem saltar para o ângulo absoluto).
 */
export function deltaRotacao(anguloInicial: number, anguloAtual: number): number {
  let d = anguloAtual - anguloInicial
  while (d > 180) d -= 360
  while (d < -180) d += 360
  return d
}

/**
 * Move um conjunto de itens pelo mesmo delta (px → %, pela escala da foto),
 * respeitando o clamp individual. Usado no drag de multiseleção.
 */
export function moverGrupo(
  itens: GeomItem[],
  deltaXpx: number,
  deltaYpx: number,
  fotoW: number,
  fotoH: number,
): { x: number; y: number }[] {
  return itens.map((i) => moverItem(i, deltaXpx, deltaYpx, fotoW, fotoH))
}

/**
 * Clone da seleção: cópia com novo id local e deslocamento leve (diagonal),
 * imediatamente editável. `deslocamento` em percentual da foto.
 */
export function clonarItens<T extends { id: string; x: number; y: number; tipo_item: string }>(
  itens: T[],
  novoId: () => string,
  deslocamento = 3,
): T[] {
  return itens.map((i) => ({
    ...i,
    id: novoId(),
    x: clampPct(i.x + deslocamento),
    y: clampPct(i.y + deslocamento),
  }))
}

/** Traz para frente: move os ids informados para o fim da lista (topo do z). */
export function trazerParaFrente(ids: string[], ordem: string[]): string[] {
  const alvo = ordem.filter((id) => ids.includes(id))
  const resto = ordem.filter((id) => !ids.includes(id))
  return [...resto, ...alvo]
}

/** Envia para trás: move os ids informados para o início da lista (fundo do z). */
export function enviarParaTras(ids: string[], ordem: string[]): string[] {
  const alvo = ordem.filter((id) => ids.includes(id))
  const resto = ordem.filter((id) => !ids.includes(id))
  return [...alvo, ...resto]
}

/**
 * Redimensionamento por canto com canto OPOSTO fixo (comportamento de editor):
 * `canto` diz qual handle está sendo arrastado; o ponteiro (percentual) e o
 * item ORIGINAL definem o novo centro+largura+altura.
 */
export type CantoHandle = 'nw' | 'ne' | 'sw' | 'se'

export function redimensionarPorCanto(
  original: GeomItem,
  canto: CantoHandle,
  pointerXPct: number,
  pointerYPct: number,
  manterProporcao: boolean,
): { x: number; y: number; largura: number; altura: number } | null {
  const MIN = 2
  const fx =
    canto === 'nw' || canto === 'sw'
      ? original.x + original.largura / 2
      : original.x - original.largura / 2
  const fy =
    canto === 'nw' || canto === 'ne'
      ? original.y + original.altura / 2
      : original.y - original.altura / 2
  let largura = Math.max(MIN, Math.abs(pointerXPct - fx))
  let altura = Math.max(MIN, Math.abs(pointerYPct - fy))
  if (manterProporcao && original.altura > 0) {
    const proporcao = original.largura / original.altura
    if (largura / altura > proporcao) {
      altura = largura / proporcao
    } else {
      largura = altura * proporcao
    }
  }
  if (largura < MIN || altura < MIN) return null
  const cx = canto === 'nw' || canto === 'sw' ? fx + largura / 2 : fx - largura / 2
  const cy = canto === 'nw' || canto === 'ne' ? fy + altura / 2 : fy - altura / 2
  return {
    x: clampPct(cx),
    y: clampPct(cy),
    largura: clampPct(largura),
    altura: clampPct(altura),
  }
}

/**
 * Ponto em coordenadas de percentual dentro da caixa NÃO girada do item?
 * (usado pelo clique de seleção em itens girados, aproximação da caixa).
 */
export function pontoNoItem(
  item: Pick<GeomItem, 'x' | 'y' | 'largura' | 'altura'>,
  px: number,
  py: number,
): boolean {
  const { hw, hh } = meiaDiagonal(item as GeomItem)
  return Math.abs(px - item.x) <= hw && Math.abs(py - item.y) <= hh
}

/**
 * Hit-test REAL considerando a rotação: converte o ponto (percentual) para o
 * referencial do item girando-o pelo ângulo inverso e testa contra a caixa
 * não girada. Usado pelo pointerdown do editor para descobrir qual item
 * (do topo da pilha para baixo) foi clicado — sem depender de handlers DOM.
 */
export function pontoNoItemRotacionado(
  item: Pick<GeomItem, 'x' | 'y' | 'largura' | 'altura' | 'rotacao'>,
  px: number,
  py: number,
): boolean {
  const rad = (-item.rotacao * Math.PI) / 180
  const dx = px - item.x
  const dy = py - item.y
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad)
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad)
  const hw = item.largura / 2 + TOLERANCIA_HIT_PCT
  const hh = item.altura / 2 + TOLERANCIA_HIT_PCT
  return Math.abs(lx) <= hw && Math.abs(ly) <= hh
}

/** Alças de canto giradas junto com o item: posição da ALÇA (percentual). */
export function posicaoCantoGirado(
  item: Pick<GeomItem, 'x' | 'y' | 'largura' | 'altura' | 'rotacao'>,
  canto: CantoHandle,
): { x: number; y: number } {
  const sx = canto === 'nw' || canto === 'sw' ? -1 : 1
  const sy = canto === 'nw' || canto === 'ne' ? -1 : 1
  const lx = (sx * item.largura) / 2
  const ly = (sy * item.altura) / 2
  const rad = (item.rotacao * Math.PI) / 180
  return {
    x: item.x + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: item.y + lx * Math.sin(rad) + ly * Math.cos(rad),
  }
}

/** Alça de rotação: acima do centro do item, girada junto com ele. */
export function posicaoAlcaGirar(
  item: Pick<GeomItem, 'x' | 'y' | 'largura' | 'altura' | 'rotacao'>,
): { x: number; y: number } {
  const rad = (item.rotacao * Math.PI) / 180
  const dist = item.altura / 2 + TOLERANCIA_HIT_PCT * 1.5
  return {
    x: item.x - dist * Math.sin(rad),
    y: item.y - dist * Math.cos(rad),
  }
}

/**
 * O ponto (percentual) acertou alguma ALÇA do item (alça de girar no topo ou
 * uma das 4 de canto)? Retorna o modo do drag correspondente, ou null.
 * Usa as MESMAS fórmulas de posição que o VistaItemLayer desenha.
 */
export function modoPorAlca(
  item: Pick<GeomItem, 'x' | 'y' | 'largura' | 'altura' | 'rotacao'>,
  px: number,
  py: number,
  tolerancia: { x: number; y: number },
): { mode: 'girar' | 'redimensionar'; canto?: CantoHandle } | null {
  const g = posicaoAlcaGirar(item)
  if (Math.hypot(px - g.x, py - g.y) <= tolerancia.x) {
    return { mode: 'girar' }
  }
  for (const canto of ['nw', 'ne', 'sw', 'se'] as CantoHandle[]) {
    const c = posicaoCantoGirado(item, canto)
    // Tolerância por eixo (alça quadrada na tela ~10px convertida para %).
    if (Math.abs(px - c.x) <= tolerancia.x && Math.abs(py - c.y) <= tolerancia.y) {
      return { mode: 'redimensionar', canto }
    }
  }
  return null
}
