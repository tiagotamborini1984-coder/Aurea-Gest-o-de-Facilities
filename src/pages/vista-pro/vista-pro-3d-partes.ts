// Geometria 3D em PARTES do Aurea Vista Pro (módulo PURO, testável).
// A partir do layout (paredes + itens), produz as primitivas que o render
// isométrico desenha: caixas sólidas e caixas de vidro — cada TIPO de item
// com forma própria (porta = folha(s) finas com folga central, mesa = tampo
// + pés, sofá = base + encosto + braços, ...). Tudo na MESMA convenção de
// mundo do editor 2D: parede = faixa CENTRADA no eixo do segmento (como o
// <line strokeWidth> do 2D) e item/partes rotacionadas em torno do CENTRO
// (como o rotate(rot cx cy) do 2D). Assim o que está sobre a parede no 2D
// aparece inserido na parede no 3D e a posição relativa é preservada.
import type { VistaProItem, VistaProLayout, VistaProWall } from './vista-pro-model'
import { corDoItem, VISTA_PRO_COR_PAREDE } from './vista-pro-model'
import {
  materialDoItem,
  paredeDoLayout,
  type MaterialItem,
  type MaterialParede,
} from './vista-pro-materiais'

export const ALTURA_PAREDE_3D = 280 // cm
export const PEITORIL_JANELA = 110 // cm: vidro da janela vai do peitoril até +110
const ALTURA_FOLHA_PORTA = 205 // folha da porta (vão de 210 com folga da moldura)
const ALTURA_VAO_PORTA = 210 // recorte da parede sob a porta
const ESPESSURA_FOLHA = 5 // cm: folha da porta no 3D (fina, não um muro)

export type P2 = [number, number]
export type P3 = [number, number, number]

// --- caixa sólida (paredes, móveis, folhas de porta) ---
export interface Caixa {
  chave: string
  /** 4 cantos da base NO MUNDO (ordem perimetral). */
  base: P2[]
  /** z inicial (peitoril, para janelas/placas) e altura, em cm. */
  z0: number
  h: number
  cor: string
  material?: MaterialItem
  materialParede?: MaterialParede
  tipo?: 'parede' | 'item'
}

// --- caixa translúcida (vidro de janela/box) ---
export interface Vidro {
  chave: string
  base: P2[]
  z0: number
  h: number
}

export interface Geometria3D {
  caixas: Caixa[]
  vidros: Vidro[]
}

/** Escurece um hex por um fator (sombreamento das faces laterais). */
export function escurecer(hex: string, fator: number): string {
  const m = hex.match(/^#([0-9a-f]{6})$/i)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const r = Math.round(((n >> 16) & 255) * fator)
  const g = Math.round(((n >> 8) & 255) * fator)
  const b = Math.round((n & 255) * fator)
  return `rgb(${r},${g},${b})`
}

/** Cantos no mundo de um item, rotacionado em torno do CENTRO (como no 2D). */
export function cantosDoItem(it: VistaProItem): P2[] {
  return cantosLocal(it, it.x, it.y, it.w, it.h)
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

/**
 * Cantos no mundo de um retângulo LOCAL do item (rotaciona em torno do centro).
 * (x, y, w, h) é a sub-caixa no espaço LOCAL do item (como no 2D); o CENTRO da
 * sub-caixa é deslocado do centro do item e ESSE offset também rotaciona com o
 * item — sem isso, numa porta dupla girada o deslocamento "lado a lado" das
 * folhas sai no eixo errado (uma na frente da outra em vez de ao longo da parede).
 */
function cantosLocal(it: VistaProItem, x: number, y: number, w: number, h: number): P2[] {
  const cx = it.x + it.w / 2
  const cy = it.y + it.h / 2
  const rad = (it.rot * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const ox = x + w / 2 - cx
  const oy = y + h / 2 - cy
  const pcx = cx + ox * cos - oy * sin
  const pcy = cy + ox * sin + oy * cos
  const hw = w / 2
  const hh = h / 2
  return (
    [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ] as const
  ).map(([lx, ly]) => [pcx + lx * cos - ly * sin, pcy + lx * sin + ly * cos] as P2)
}

function caixa(
  partes: Geometria3D,
  chave: string,
  it: VistaProItem,
  x: number,
  y: number,
  w: number,
  h: number,
  z0: number,
  altura: number,
  cor: string,
  mat?: MaterialItem,
): void {
  partes.caixas.push({
    chave,
    base: cantosLocal(it, x, y, w, h),
    z0,
    h: altura,
    cor,
    material: mat ?? materialDoItem(it),
    tipo: 'item',
  })
}

function vidro(
  partes: Geometria3D,
  chave: string,
  it: VistaProItem,
  x: number,
  y: number,
  w: number,
  h: number,
  z0: number,
  altura: number,
): void {
  partes.vidros.push({ chave, base: cantosLocal(it, x, y, w, h), z0, h: altura })
}

// --- recorte de aberturas na parede ---

/** Itens-abertura DESSA parede (centro perto do eixo, dentro do segmento). */
export function aberturasNaParede(w: VistaProWall, items: VistaProItem[]): VistaProItem[] {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const comp = Math.hypot(dx, dy)
  const ux = comp > 0 ? dx / comp : 1
  const uy = comp > 0 ? dy / comp : 0
  return items.filter((a) => {
    if (a.kind !== 'porta' && a.kind !== 'porta_dupla' && a.kind !== 'janela') return false
    const cx = a.x + a.w / 2
    const cy = a.y + a.h / 2
    const lx = (cx - w.x1) * ux + (cy - w.y1) * uy
    const ly = Math.abs((cx - w.x1) * -uy + (cy - w.y1) * ux)
    const larg = Math.max(a.w, a.h)
    return ly <= w.espessura / 2 + 2 && lx >= -larg && lx <= comp + larg
  })
}

/**
 * Pedaços da parede com os vãos abertos: para cada abertura, o trecho de
 * parede fica vazio na altura do vão (a folha/vidro da abertura preenche) e
 * sobra sólido abaixo (peitoril da janela) e acima (verga).
 */
export function caixasDaParede(
  w: VistaProWall,
  items: VistaProItem[],
  paredeInfo?: { material: MaterialParede; cor?: string },
): Caixa[] {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const comp = Math.hypot(dx, dy)
  const ux = comp > 0 ? dx / comp : 1
  const uy = comp > 0 ? dy / comp : 0

  // aberturas como faixas [inicio, fim] no eixo, ordenadas
  const faixas = aberturasNaParede(w, items)
    .map((a) => {
      const cx = a.x + a.w / 2
      const cy = a.y + a.h / 2
      const lx = (cx - w.x1) * ux + (cy - w.y1) * uy
      const larg = Math.max(a.w, a.h)
      return { a, inicio: lx - larg / 2, fim: lx + larg / 2 }
    })
    .filter((r) => r.fim > 0 && r.inicio < comp)
    .sort((r1, r2) => r1.inicio - r2.inicio)

  const esp = w.espessura / 2
  const trecho = (s: number, e: number): P2[] => {
    const ax = w.x1 + ux * s
    const ay = w.y1 + uy * s
    const bx = w.x1 + ux * e
    const by = w.y1 + uy * e
    return [
      [ax - uy * esp, ay + ux * esp],
      [bx - uy * esp, by + ux * esp],
      [bx + uy * esp, by - ux * esp],
      [ax + uy * esp, ay - ux * esp],
    ]
  }

  const out: Caixa[] = []
  let cursor = 0
  const push = (s: number, e: number, z0: number, h: number) => {
    if (e - s < 1 || h < 1) return
    out.push({
      chave: `w-${w.id}-${Math.round(s)}-${Math.round(z0)}`,
      base: trecho(s, e),
      z0,
      h,
      cor: paredeInfo?.cor ?? VISTA_PRO_COR_PAREDE,
      materialParede: paredeInfo?.material ?? 'lisa',
      tipo: 'parede',
    })
  }
  for (const r of faixas) {
    const s = Math.max(0, r.inicio)
    const e = Math.min(comp, r.fim)
    push(cursor, s, 0, ALTURA_PAREDE_3D) // trecho sólido antes do vão
    const z0 = r.a.kind === 'janela' ? PEITORIL_JANELA : 0
    const hVao = r.a.kind === 'janela' ? 110 : ALTURA_VAO_PORTA
    push(s, e, 0, z0) // abaixo do vão (peitoril da janela)
    push(s, e, z0 + hVao, ALTURA_PAREDE_3D - (z0 + hVao)) // acima (verga)
    cursor = e
  }
  push(cursor, comp, 0, ALTURA_PAREDE_3D)
  return out
}

// --- formas por tipo de item ---

/** 4 pés recuados dos cantos (mesa/cadeira). */
function pes(
  it: VistaProItem,
  lado: number,
  altura: number,
): { base: P2[]; z0: number; h: number }[] {
  const recuo = 6
  const pos: [number, number][] = [
    [it.x + recuo, it.y + recuo],
    [it.x + it.w - recuo - lado, it.y + recuo],
    [it.x + it.w - recuo - lado, it.y + it.h - recuo - lado],
    [it.x + recuo, it.y + it.h - recuo - lado],
  ]
  return pos.map(([x, y]) => ({ base: cantosLocal(it, x, y, lado, lado), z0: 0, h: altura }))
}

/** Partes 3D de um item, por KIND — cada tipo com forma própria e reconhecível. */
export function partesDoItem(it: VistaProItem, g: Geometria3D): void {
  const cor = corDoItem(it)
  const chave = `i-${it.id}`
  const cx = it.x + it.w / 2
  const cy = it.y + it.h / 2

  switch (it.kind) {
    case 'porta':
    case 'porta_dupla': {
      // folha(s) FINAS no plano da parede, com folga central na dupla
      const larg = Math.max(it.w, it.h)
      const folhas = it.kind === 'porta_dupla' ? 2 : 1
      const folga = folhas === 2 ? ESPESSURA_FOLHA : 0
      const folhaLarg = (larg - folga) / folhas
      for (let i = 0; i < folhas; i++) {
        const lx = -larg / 2 + i * (folhaLarg + folga)
        caixa(
          g,
          `${chave}-folha${i}`,
          it,
          cx + lx,
          cy - ESPESSURA_FOLHA / 2,
          folhaLarg,
          ESPESSURA_FOLHA,
          0,
          ALTURA_FOLHA_PORTA,
          cor,
        )
        // puxador na borda interna de cada folha
        const px = folhas === 2 ? (i === 0 ? folhaLarg - 6 : 6) : folhaLarg - 6
        caixa(g, `${chave}-puxador${i}`, it, cx + lx + px, cy - 1.5, 3, 3, 100, 25, '#78716c')
      }
      break
    }
    case 'janela': {
      // vidro elevado no peitoril + caixilho em cruz + peitoril e verga
      const larg = Math.max(it.w, it.h)
      const esp = Math.min(it.w, it.h)
      vidro(g, `${chave}-vidro`, it, cx - larg / 2, cy - esp / 2, larg, esp, PEITORIL_JANELA, 110)
      caixa(
        g,
        `${chave}-peitoril`,
        it,
        cx - larg / 2,
        cy - esp / 2 - 2,
        larg,
        esp + 4,
        PEITORIL_JANELA - 6,
        6,
        cor,
      )
      caixa(
        g,
        `${chave}-verga`,
        it,
        cx - larg / 2,
        cy - esp / 2 - 2,
        larg,
        esp + 4,
        PEITORIL_JANELA + 110,
        6,
        cor,
      )
      caixa(
        g,
        `${chave}-caixilhoV`,
        it,
        cx - 2,
        cy - esp / 2 - 1,
        4,
        esp + 2,
        PEITORIL_JANELA,
        110,
        cor,
      )
      caixa(
        g,
        `${chave}-caixilhoH`,
        it,
        cx - larg / 2,
        cy - 2,
        larg,
        4,
        PEITORIL_JANELA + 53,
        4,
        cor,
      )
      break
    }
    case 'mesa':
    case 'estacao':
    case 'estacao_l':
    case 'mesa_quadrada':
    case 'mesa_reuniao':
    case 'mesa_reuniao_grande': {
      // tampo fino no nível 75 + pés estilizados
      const espTampo = it.kind === 'mesa_reuniao_grande' ? 6 : 4
      const altMesa = 75
      caixa(g, `${chave}-tampo`, it, it.x, it.y, it.w, it.h, altMesa - espTampo, espTampo, cor)

      if (it.kind === 'mesa_reuniao_grande') {
        // mesa de reunião grande: 3 pares de pés robustos + calha central
        const numPares = 3
        const stepX = (it.w - 40) / (numPares - 1)
        for (let i = 0; i < numPares; i++) {
          const px = it.x + 20 + i * stepX - 5
          caixa(
            g,
            `${chave}-baseA${i}`,
            it,
            px,
            it.y + 12,
            10,
            8,
            0,
            altMesa - espTampo,
            escurecer(cor, 0.82),
          )
          caixa(
            g,
            `${chave}-baseB${i}`,
            it,
            px,
            it.y + it.h - 20,
            10,
            8,
            0,
            altMesa - espTampo,
            escurecer(cor, 0.82),
          )
        }
        // calha central de conectividade
        caixa(
          g,
          `${chave}-calha`,
          it,
          cx - it.w * 0.25,
          cy - 6,
          it.w * 0.5,
          12,
          altMesa - 1,
          1.5,
          '#1e293b',
          'metal',
        )
      } else {
        for (const [i, pe] of pes(it, 6, altMesa - espTampo).entries()) {
          g.caixas.push({
            chave: `${chave}-pe${i}`,
            base: pe.base,
            z0: 0,
            h: altMesa - espTampo,
            cor: escurecer(cor, 0.85),
            material: materialDoItem(it),
            tipo: 'item',
          })
        }
      }
      break
    }
    case 'mesa_redonda': {
      // Mesa redonda: tampo octogonal / cruzado no nível 75 + pedestal central
      const esp = 4
      const r = Math.min(it.w, it.h) / 2
      // cruzeta octogonal do tampo: retângulo horizontal + vertical formando octógono
      caixa(g, `${chave}-tampoH`, it, cx - r, cy - r * 0.72, r * 2, r * 1.44, 75 - esp, esp, cor)
      caixa(g, `${chave}-tampoV`, it, cx - r * 0.72, cy - r, r * 1.44, r * 2, 75 - esp, esp, cor)
      // coluna central cilíndrica (caixa central)
      caixa(
        g,
        `${chave}-coluna`,
        it,
        cx - 6,
        cy - 6,
        12,
        12,
        4,
        71 - esp,
        escurecer(cor, 0.8),
        'metal',
      )
      // base disco no chão
      caixa(
        g,
        `${chave}-discoChao`,
        it,
        cx - r * 0.55,
        cy - r * 0.55,
        r * 1.1,
        r * 1.1,
        0,
        4,
        escurecer(cor, 0.85),
        'metal',
      )
      break
    }
    case 'mesa_bistro': {
      // Mesa alta (bistrô): altura 105 cm, tampo 70x70, coluna esguia metálica
      const esp = 3.5
      const altBistro = 105
      const r = Math.min(it.w, it.h) / 2
      caixa(
        g,
        `${chave}-tampoH`,
        it,
        cx - r,
        cy - r * 0.72,
        r * 2,
        r * 1.44,
        altBistro - esp,
        esp,
        cor,
      )
      caixa(
        g,
        `${chave}-tampoV`,
        it,
        cx - r * 0.72,
        cy - r,
        r * 1.44,
        r * 2,
        altBistro - esp,
        esp,
        cor,
      )
      caixa(
        g,
        `${chave}-coluna`,
        it,
        cx - 4,
        cy - 4,
        8,
        8,
        3,
        altBistro - esp - 3,
        escurecer(cor, 0.82),
        'metal',
      )
      caixa(
        g,
        `${chave}-base`,
        it,
        cx - r * 0.5,
        cy - r * 0.5,
        r,
        r,
        0,
        3,
        escurecer(cor, 0.88),
        'metal',
      )
      break
    }
    case 'banqueta': {
      // Banqueta alta: assento a 78 cm + 4 pernas esguias com aro
      const altAssento = 78
      caixa(g, `${chave}-assento`, it, cx - 18, cy - 18, 36, 36, altAssento, 6, cor)
      for (const [i, pe] of pes(it, 4, altAssento).entries()) {
        g.caixas.push({
          chave: `${chave}-pe${i}`,
          base: pe.base,
          z0: 0,
          h: altAssento,
          cor: escurecer(cor, 0.78),
          material: 'metal',
          tipo: 'item',
        })
      }
      // aro apoio de pés
      caixa(g, `${chave}-aro`, it, cx - 16, cy - 16, 32, 32, 28, 3, escurecer(cor, 0.75), 'metal')
      break
    }
    case 'cadeira_escritorio': {
      // Cadeira de escritório: assento + encosto curvo + pistão central + estrela de rodízios
      caixa(g, `${chave}-assento`, it, it.x + 4, it.y + 4, it.w - 8, it.h - 8, 46, 6, cor)
      caixa(
        g,
        `${chave}-encosto`,
        it,
        it.x + 6,
        it.y + 4,
        it.w - 12,
        8,
        52,
        48,
        escurecer(cor, 0.92),
      )
      // braços
      caixa(g, `${chave}-bracoE`, it, it.x + 2, it.y + 12, 4, it.h - 20, 52, 16, '#334155', 'metal')
      caixa(
        g,
        `${chave}-bracoD`,
        it,
        it.x + it.w - 6,
        it.y + 12,
        4,
        it.h - 20,
        52,
        16,
        '#334155',
        'metal',
      )
      // pistão a gás
      caixa(g, `${chave}-pistao`, it, cx - 3.5, cy - 3.5, 7, 7, 12, 34, '#475569', 'metal')
      // aranha / estrela de base
      caixa(g, `${chave}-baseX`, it, cx - 22, cy - 4, 44, 8, 8, 4, '#1e293b', 'metal')
      caixa(g, `${chave}-baseY`, it, cx - 4, cy - 22, 8, 44, 8, 4, '#1e293b', 'metal')
      // rodízios
      const radRod = 18
      const rodd: [number, number][] = [
        [cx - radRod, cy],
        [cx + radRod, cy],
        [cx, cy - radRod],
        [cx, cy + radRod],
      ]
      for (const [i, [rx, ry]] of rodd.entries()) {
        caixa(g, `${chave}-rod${i}`, it, rx - 2.5, ry - 2.5, 5, 5, 0, 8, '#0f172a', 'metal')
      }
      break
    }
    case 'cadeira_estofada': {
      // Cadeira estofada nobre: assento macio z=42..50 + encosto estofado z=50..88 + pernas madeira/metal
      caixa(g, `${chave}-assento`, it, it.x + 3, it.y + 3, it.w - 6, it.h - 6, 42, 8, cor, 'tecido')
      caixa(
        g,
        `${chave}-encosto`,
        it,
        it.x + 3,
        it.y + 3,
        it.w - 6,
        10,
        50,
        42,
        escurecer(cor, 0.94),
        'tecido',
      )
      for (const [i, pe] of pes(it, 4.5, 42).entries()) {
        g.caixas.push({
          chave: `${chave}-pe${i}`,
          base: pe.base,
          z0: 0,
          h: 42,
          cor: escurecer(cor, 0.75),
          material: materialDoItem(it),
          tipo: 'item',
        })
      }
      break
    }
    case 'cadeira':
    case 'cadeira_reuniao': {
      // assento + encosto + 4 pés
      caixa(g, `${chave}-assento`, it, it.x + 2, it.y + 2, it.w - 4, it.h - 4, 43, 5, cor)
      const eh = Math.max(5, it.h * 0.14)
      caixa(
        g,
        `${chave}-encosto`,
        it,
        it.x + 2,
        it.y + 2,
        it.w - 4,
        eh,
        48,
        40,
        escurecer(cor, 0.9),
      )
      for (const [i, pe] of pes(it, 5, 43).entries()) {
        g.caixas.push({
          chave: `${chave}-pe${i}`,
          base: pe.base,
          z0: 0,
          h: 43,
          cor: escurecer(cor, 0.8),
        })
      }
      break
    }
    case 'sofa':
    case 'poltrona': {
      // base + encosto alto no lado norte + braços leste/oeste
      const braco = Math.max(8, Math.min(it.w, it.h) * 0.14)
      caixa(
        g,
        `${chave}-base`,
        it,
        it.x + braco,
        it.y + braco * 0.6,
        it.w - braco * 2,
        it.h - braco * 0.6,
        12,
        28,
        cor,
      )
      caixa(
        g,
        `${chave}-encosto`,
        it,
        it.x + braco,
        it.y,
        it.w - braco * 2,
        braco * 1.4,
        12,
        65,
        escurecer(cor, 0.92),
      )
      caixa(
        g,
        `${chave}-bracoE`,
        it,
        it.x,
        it.y + braco * 0.6,
        braco,
        it.h - braco * 0.6,
        12,
        45,
        escurecer(cor, 0.95),
      )
      caixa(
        g,
        `${chave}-bracoD`,
        it,
        it.x + it.w - braco,
        it.y + braco * 0.6,
        braco,
        it.h - braco * 0.6,
        12,
        45,
        escurecer(cor, 0.95),
      )
      break
    }
    case 'geladeira': {
      // corpo alto + porta com puxador vertical na borda
      caixa(g, `${chave}-corpo`, it, it.x, it.y, it.w, it.h, 0, 200, cor)
      const fx = Math.max(2, it.w * 0.08)
      caixa(g, `${chave}-friso`, it, cx - 1, it.y, 2, it.h, 0, 200, escurecer(cor, 0.7))
      caixa(g, `${chave}-puxador`, it, it.x + it.w - fx - 2, cy - 30, 3, 20, 140, 20, '#e2e8f0')
      break
    }
    case 'armario':
    case 'estante': {
      // corpo + friso vertical (portas duplas); estante = laterais + prateleiras
      if (it.kind === 'estante') {
        const lado = Math.max(3, it.w * 0.05)
        caixa(g, `${chave}-latE`, it, it.x, it.y, lado, it.h, 0, 200, cor)
        caixa(g, `${chave}-latD`, it, it.x + it.w - lado, it.y, lado, it.h, 0, 200, cor)
        for (const z of [5, 65, 130, 195]) {
          caixa(
            g,
            `${chave}-prat${z}`,
            it,
            it.x + lado,
            it.y,
            it.w - lado * 2,
            it.h,
            z,
            4,
            escurecer(cor, 0.85),
          )
        }
      } else {
        caixa(g, `${chave}-corpo`, it, it.x, it.y, it.w, it.h, 0, 200, cor)
        caixa(g, `${chave}-friso`, it, cx - 1, it.y, 2, it.h, 0, 200, escurecer(cor, 0.7))
      }
      break
    }
    case 'balcao':
    case 'pia_copa': {
      // balcão/pia de copa: corpo 110 + tampo
      caixa(g, `${chave}-corpo`, it, it.x, it.y, it.w, it.h, 0, 100, cor)
      caixa(
        g,
        `${chave}-tampo`,
        it,
        it.x - 2,
        it.y - 2,
        it.w + 4,
        it.h + 4,
        100,
        5,
        escurecer(cor, 0.85),
      )
      if (it.kind === 'pia_copa') {
        const t = 4
        caixa(g, `${chave}-cuba`, it, cx - 25, cy - 15, 50, 30, 105, 3, '#cbd5e1')
        caixa(g, `${chave}-torneira`, it, cx - t / 2, it.y + 6, t, t, 108, 18, '#9ca3af')
      }
      break
    }
    case 'pia': {
      // pia de banheiro: coluna + cuba + torneira
      caixa(
        g,
        `${chave}-coluna`,
        it,
        cx - it.w * 0.15,
        cy - it.h * 0.1,
        it.w * 0.3,
        it.h * 0.5,
        0,
        60,
        escurecer(cor, 0.9),
      )
      caixa(g, `${chave}-cuba`, it, it.x, it.y, it.w, it.h, 60, 12, cor)
      const t = 4
      caixa(g, `${chave}-torneira`, it, cx - t / 2, it.y + 5, t, t, 72, 15, '#9ca3af')
      break
    }
    case 'vaso': {
      // vaso sanitário: base + assento + caixa acoplada atrás
      caixa(
        g,
        `${chave}-base`,
        it,
        cx - it.w * 0.3,
        cy - it.h * 0.15,
        it.w * 0.6,
        it.h * 0.5,
        0,
        40,
        cor,
      )
      caixa(
        g,
        `${chave}-assento`,
        it,
        cx - it.w * 0.35,
        cy - it.h * 0.25,
        it.w * 0.7,
        it.h * 0.6,
        40,
        5,
        escurecer(cor, 0.88),
      )
      caixa(
        g,
        `${chave}-tanque`,
        it,
        cx - it.w * 0.4,
        it.y + it.h * 0.65,
        it.w * 0.8,
        it.h * 0.25,
        0,
        75,
        escurecer(cor, 0.95),
      )
      break
    }
    case 'mictorio': {
      // placa inclinada na parede, elevada
      caixa(g, `${chave}-corpo`, it, it.x, it.y, it.w, it.h, 60, 60, cor)
      break
    }
    case 'bebedouro': {
      // coluna + cuba superior
      caixa(
        g,
        `${chave}-coluna`,
        it,
        it.x + it.w * 0.15,
        it.y + it.h * 0.15,
        it.w * 0.7,
        it.h * 0.7,
        0,
        85,
        cor,
      )
      caixa(g, `${chave}-cuba`, it, it.x, it.y, it.w, it.h, 85, 15, escurecer(cor, 0.85))
      break
    }
    case 'box': {
      // bandeja + 2 painéis de vidro
      caixa(g, `${chave}-bandeja`, it, it.x, it.y, it.w, it.h, 0, 8, escurecer(cor, 0.9))
      vidro(g, `${chave}-vidro1`, it, it.x, it.y, Math.max(4, it.w * 0.06), it.h, 8, 190)
      vidro(
        g,
        `${chave}-vidro2`,
        it,
        it.x,
        it.y + it.h - Math.max(4, it.h * 0.06),
        it.w,
        Math.max(4, it.h * 0.06),
        8,
        190,
      )
      break
    }
    case 'micro_ondas': {
      // corpo + porta com janela escura
      caixa(g, `${chave}-corpo`, it, it.x, it.y, it.w, it.h, 0, 32, cor)
      caixa(
        g,
        `${chave}-porta`,
        it,
        it.x + it.w * 0.15,
        it.y + it.h * 0.2,
        it.w * 0.55,
        it.h * 0.6,
        4,
        24,
        '#334155',
      )
      break
    }
    case 'impressora': {
      // base + corpo + bandeja de papel
      caixa(
        g,
        `${chave}-base`,
        it,
        it.x + it.w * 0.1,
        it.y + it.h * 0.1,
        it.w * 0.8,
        it.h * 0.8,
        0,
        55,
        cor,
      )
      caixa(
        g,
        `${chave}-topo`,
        it,
        it.x + it.w * 0.2,
        it.y + it.h * 0.2,
        it.w * 0.6,
        it.h * 0.6,
        55,
        20,
        escurecer(cor, 0.85),
      )
      break
    }
    case 'televisao': {
      // painel escuro sobre pedestal
      caixa(g, `${chave}-painel`, it, it.x, it.y, it.w, it.h, 95, 45, '#1e293b')
      caixa(g, `${chave}-suporte`, it, cx - 5, cy - 5, 10, 10, 0, 95, '#64748b')
      break
    }
    case 'placa':
    case 'saida_emergencia': {
      // placa suspensa no alto
      caixa(g, `${chave}-placa`, it, it.x, it.y, it.w, it.h, 200, 25, cor)
      break
    }
    case 'planta': {
      // vaso + folhagem em cruz
      const vasoW = it.w * 0.5
      const altVaso = Math.min(40, it.h * 0.45)
      caixa(
        g,
        `${chave}-vaso`,
        it,
        cx - vasoW / 2,
        cy - vasoW / 2,
        vasoW,
        vasoW,
        0,
        altVaso,
        '#92400e',
      )
      const folha = it.w * 0.9
      caixa(
        g,
        `${chave}-folhagem1`,
        it,
        cx - folha / 2,
        cy - folha * 0.15,
        folha,
        folha * 0.3,
        altVaso,
        folha * 0.35,
        cor,
      )
      caixa(
        g,
        `${chave}-folhagem2`,
        it,
        cx - folha * 0.15,
        cy - folha / 2,
        folha * 0.3,
        folha,
        altVaso,
        folha * 0.35,
        escurecer(cor, 0.9),
      )
      break
    }
    case 'divisoria': {
      // painel fino alto
      caixa(g, `${chave}-painel`, it, it.x, it.y, it.w, it.h, 0, 180, cor)
      break
    }
    default: {
      // fallback: caixa da categoria
      caixa(g, chave, it, it.x, it.y, it.w, it.h, 0, 75, cor)
      break
    }
  }
}

/** Geometria completa do layout: paredes recortadas + itens em partes. */
export function geometriaDoLayout(layout: VistaProLayout): Geometria3D {
  const g: Geometria3D = { caixas: [], vidros: [] }
  const paredeInfo = paredeDoLayout(layout)
  for (const w of layout.walls) {
    if (Math.hypot(w.x2 - w.x1, w.y2 - w.y1) < 1) continue
    g.caixas.push(...caixasDaParede(w, layout.items, paredeInfo))
  }
  for (const it of layout.items) partesDoItem(it, g)
  return g
}

/** Compat: só as caixas (vidros ignorados). Mantido para testes antigos. */
export function caixasDoLayout(layout: VistaProLayout): Caixa[] {
  return geometriaDoLayout(layout).caixas
}
