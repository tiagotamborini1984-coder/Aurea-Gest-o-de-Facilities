// Modelo do Aurea Vista Pro: tipos do layout (salvo em JSONB), catálogo de itens
// corporativos e utilitários puros. Unidades do mundo: centímetros.

export const VISTA_PRO_FEATURE_KEY = 'aurea_vista_pro'
export const VISTA_PRO_GRID = 10
export const VISTA_PRO_MIN_TAM = 10
export const VISTA_PRO_DND_MIME = 'application/x-vista-pro-kind'
export const VISTA_PRO_ESPESSURAS = [10, 15, 20, 30] as const

export const VISTA_PRO_KINDS = [
  'mesa',
  'cadeira',
  'estacao',
  'mesa_reuniao',
  'cadeira_reuniao',
  'vaso',
  'pia',
  'mictorio',
  'box',
  'balcao',
  'armario',
  'planta',
  'bebedouro',
  'divisoria',
] as const

export type VistaProKind = (typeof VISTA_PRO_KINDS)[number]

export interface VistaProItem {
  id: string
  kind: VistaProKind
  x: number
  y: number
  w: number
  h: number
  rot: number
}

export interface VistaProWall {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  espessura: number
}

export interface VistaProLayout {
  // Imagem de fundo: tamanho em pixels e escala (cm por pixel)
  fundo?: { w: number; h: number; escala: number }
  items: VistaProItem[]
  walls: VistaProWall[]
}

export const VISTA_PRO_CATEGORIAS = [
  'Escritório',
  'Reunião',
  'Banheiro',
  'Recepção',
  'Armazenamento',
  'Outros',
] as const

export type VistaProCategoria = (typeof VISTA_PRO_CATEGORIAS)[number]

export interface VistaProCatalogoItem {
  kind: VistaProKind
  label: string
  categoria: VistaProCategoria
  w: number
  h: number
}

export const VISTA_PRO_CATALOGO: VistaProCatalogoItem[] = [
  { kind: 'mesa', label: 'Mesa', categoria: 'Escritório', w: 140, h: 70 },
  { kind: 'cadeira', label: 'Cadeira', categoria: 'Escritório', w: 55, h: 55 },
  { kind: 'estacao', label: 'Estação de trabalho', categoria: 'Escritório', w: 160, h: 80 },
  { kind: 'mesa_reuniao', label: 'Mesa de reunião', categoria: 'Reunião', w: 240, h: 120 },
  { kind: 'cadeira_reuniao', label: 'Cadeira de reunião', categoria: 'Reunião', w: 50, h: 50 },
  { kind: 'vaso', label: 'Vaso sanitário', categoria: 'Banheiro', w: 40, h: 65 },
  { kind: 'pia', label: 'Pia', categoria: 'Banheiro', w: 55, h: 45 },
  { kind: 'mictorio', label: 'Mictório', categoria: 'Banheiro', w: 35, h: 40 },
  { kind: 'box', label: 'Box de chuveiro', categoria: 'Banheiro', w: 90, h: 90 },
  { kind: 'balcao', label: 'Balcão de recepção', categoria: 'Recepção', w: 200, h: 70 },
  { kind: 'armario', label: 'Armário', categoria: 'Armazenamento', w: 100, h: 50 },
  { kind: 'planta', label: 'Planta decorativa', categoria: 'Outros', w: 60, h: 60 },
  { kind: 'bebedouro', label: 'Bebedouro', categoria: 'Outros', w: 40, h: 40 },
  { kind: 'divisoria', label: 'Divisória', categoria: 'Outros', w: 120, h: 8 },
]

export function catalogoPorKind(kind: VistaProKind): VistaProCatalogoItem {
  return VISTA_PRO_CATALOGO.find((c) => c.kind === kind) ?? VISTA_PRO_CATALOGO[0]
}

export function isKind(v: unknown): v is VistaProKind {
  return typeof v === 'string' && (VISTA_PRO_KINDS as readonly string[]).includes(v)
}

export function snapValor(v: number, ativo: boolean): number {
  return ativo ? Math.round(v / VISTA_PRO_GRID) * VISTA_PRO_GRID : v
}

export function layoutVazio(): VistaProLayout {
  return { items: [], walls: [] }
}

export function novoId(): string {
  return crypto.randomUUID()
}

export function criarItem(kind: VistaProKind, x: number, y: number): VistaProItem {
  const cat = catalogoPorKind(kind)
  return { id: novoId(), kind, x, y, w: cat.w, h: cat.h, rot: 0 }
}

export function criarParede(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  espessura: number,
): VistaProWall {
  return { id: novoId(), x1, y1, x2, y2, espessura }
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function isItem(v: unknown): v is VistaProItem {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return (
    typeof o.id === 'string' &&
    isKind(o.kind) &&
    num(o.x) &&
    num(o.y) &&
    num(o.w) &&
    num(o.h) &&
    num(o.rot)
  )
}

function isParede(v: unknown): v is VistaProWall {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return (
    typeof o.id === 'string' && num(o.x1) && num(o.y1) && num(o.x2) && num(o.y2) && num(o.espessura)
  )
}

// Lê o JSONB da planta de forma tolerante: descarta o que não tem o formato esperado.
export function parseLayout(raw: unknown): VistaProLayout {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const items = Array.isArray(o.items) ? o.items.filter(isItem) : []
  const walls = Array.isArray(o.walls) ? o.walls.filter(isParede) : []
  let fundo: VistaProLayout['fundo']
  if (o.fundo && typeof o.fundo === 'object') {
    const f = o.fundo as Record<string, unknown>
    if (num(f.w) && num(f.h) && num(f.escala)) fundo = { w: f.w, h: f.h, escala: f.escala }
  }
  return fundo ? { fundo, items, walls } : { items, walls }
}
