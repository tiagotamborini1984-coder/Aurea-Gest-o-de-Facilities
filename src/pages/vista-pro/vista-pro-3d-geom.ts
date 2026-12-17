// Geometria de caixas da visualização 3D do Vista Pro (módulo PURO, testável).
// CONVENÇÃO DE MUNDO — idêntica à do editor 2D:
// - parede: o segmento (x1,y1)-(x2,y2) é o EIXO e a espessura fica CENTRADA
//   nele (± espessura/2) — igual ao <line strokeWidth={espessura}> do 2D;
// - item: (x,y) é o canto do retângulo NÃO rotacionado e a rotação acontece em
//   torno do CENTRO — igual ao rotate(rot cx cy) do 2D e ao hit-test
//   (vista-pro-geom). Assim, porta/janela sobre a parede no 2D cai dentro da
//   faixa da parede no 3D, e a posição relativa às paredes é preservada.
import type { VistaProItem, VistaProLayout, VistaProWall } from './vista-pro-model'
import { catalogoPorKind, VISTA_PRO_COR_PAREDE } from './vista-pro-model'

export const ALTURA_PAREDE_3D = 280 // cm
export const PEITORIL_JANELA = 110 // cm: janela vai do peitoril até peitoril + altura

export type P2 = [number, number]
export type P3 = [number, number, number]

export interface Caixa {
  chave: string
  /** 4 cantos da base NO MUNDO (ordem perimetral). */
  base: P2[]
  /** z inicial (peitoril, para janelas) e altura da caixa, em cm. */
  z0: number
  h: number
  cor: string
}

export function alturaItem(it: VistaProItem): number {
  switch (it.kind) {
    case 'divisoria':
      return 180
    case 'armario':
    case 'estante':
    case 'geladeira':
      return 200
    case 'balcao':
    case 'pia_copa':
      return 110
    case 'porta':
    case 'porta_dupla':
      return 210
    case 'janela':
      return 110
    case 'mesa':
    case 'estacao':
    case 'estacao_l':
    case 'mesa_reuniao':
      return 75
    case 'placa':
    case 'saida_emergencia':
      return 220
    default:
      return 75
  }
}

/** Cantos no mundo de um item, rotacionado em torno do CENTRO (como no 2D). */
export function cantosDoItem(it: VistaProItem): P2[] {
  const cx = it.x + it.w / 2
  const cy = it.y + it.h / 2
  const rad = (it.rot * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const hw = it.w / 2
  const hh = it.h / 2
  return (
    [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ] as const
  ).map(([lx, ly]) => [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos] as P2)
}

/** Cantos no mundo da parede: faixa CENTRADA no eixo (como o line do 2D). */
export function cantosDaParede(w: VistaProWall): P2[] {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const comp = Math.hypot(dx, dy)
  const nx = comp > 0 ? -dy / comp : 0
  const ny = comp > 0 ? dx / comp : 0
  const e = w.espessura / 2
  return [
    [w.x1 + nx * e, w.y1 + ny * e],
    [w.x2 + nx * e, w.y2 + ny * e],
    [w.x2 - nx * e, w.y2 - ny * e],
    [w.x1 - nx * e, w.y1 - ny * e],
  ]
}

export function caixasDoLayout(layout: VistaProLayout): Caixa[] {
  const out: Caixa[] = []
  for (const w of layout.walls) {
    if (Math.hypot(w.x2 - w.x1, w.y2 - w.y1) < 1) continue
    out.push({
      chave: `w-${w.id}`,
      base: cantosDaParede(w),
      z0: 0,
      h: ALTURA_PAREDE_3D,
      cor: VISTA_PRO_COR_PAREDE,
    })
  }
  for (const it of layout.items) {
    const cat = catalogoPorKind(it.kind).categoria
    out.push({
      chave: `i-${it.id}`,
      base: cantosDoItem(it),
      // janela: caixa elevada no peitoril (não nasce do piso)
      z0: it.kind === 'janela' ? PEITORIL_JANELA : 0,
      h: alturaItem(it),
      cor: corPorCategoria(cat),
    })
  }
  return out
}

const CORES_CATEGORIA: Record<string, string> = {
  Aberturas: '#b45309',
  Escritório: '#3b82f6',
  Reunião: '#8b5cf6',
  Banheiro: '#06b6d4',
  Recepção: '#10b981',
  Copa: '#f59e0b',
  Armazenamento: '#64748b',
  Equipamentos: '#ec4899',
  Sinalização: '#ef4444',
  Outros: '#22c55e',
}

function corPorCategoria(cat: string): string {
  return CORES_CATEGORIA[cat] ?? '#94a3b8'
}
