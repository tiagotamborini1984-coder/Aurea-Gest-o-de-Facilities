// Modelo do Aurea Vista Pro: tipos do layout (salvo em JSONB), catálogo de itens
// corporativos e utilitários puros. Unidades do mundo: centímetros.
import {
  isMaterialParede,
  isMaterialPiso,
  type MaterialParede,
  type MaterialPiso,
} from './vista-pro-materiais'

export const VISTA_PRO_FEATURE_KEY = 'aurea_vista_pro'
export const VISTA_PRO_GRID = 10
export const VISTA_PRO_MIN_TAM = 10
export const VISTA_PRO_DND_MIME = 'application/x-vista-pro-kind'
export const VISTA_PRO_ESPESSURAS = [10, 15, 20, 30] as const

export const VISTA_PRO_KINDS = [
  'mesa',
  'cadeira',
  'estacao',
  'estacao_l',
  'sofa',
  'poltrona',
  'televisao',
  'mesa_reuniao',
  'mesa_redonda',
  'mesa_quadrada',
  'mesa_bistro',
  'mesa_reuniao_grande',
  'cadeira_reuniao',
  'cadeira_escritorio',
  'banqueta',
  'cadeira_estofada',
  'vaso',
  'pia',
  'mictorio',
  'box',
  'balcao',
  'armario',
  'estante',
  'planta',
  'bebedouro',
  'divisoria',
  'porta',
  'porta_dupla',
  'janela',
  'pia_copa',
  'geladeira',
  'micro_ondas',
  'impressora',
  'placa',
  'saida_emergencia',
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
  /** Cor personalizada opcional (hex #rrggbb) — sobrepõe a cor da categoria no 2D e no 3D. */
  cor?: string
  /** Material opcional do item (madeira, alumínio, vidro...) — aditivo, JSONB. */
  material?: string
  /**
   * Altura do VÃO em cm (portas e janelas) — aditiva, JSONB. Ausente = padrão
   * do kind (porta 210, janela 110). Só faz sentido para aberturas; móveis têm
   * altura pela categoria (alturaDoItem).
   */
  altura?: number
}

export interface LimitesTamanho {
  largMin: number
  largMax: number
  profMin: number
  profMax: number
}

/** Limites de largura/profundidade (cm) por tipo de item — campos da toolbar. */
export function limitesTamanho(kind: VistaProKind): LimitesTamanho {
  if (kind === 'porta') return { largMin: 60, largMax: 200, profMin: 8, profMax: 30 }
  if (kind === 'porta_dupla') return { largMin: 120, largMax: 360, profMin: 8, profMax: 30 }
  if (kind === 'janela') return { largMin: 40, largMax: 400, profMin: 8, profMax: 30 }
  return {
    largMin: VISTA_PRO_MIN_TAM,
    largMax: 600,
    profMin: VISTA_PRO_MIN_TAM,
    profMax: 600,
  }
}

export interface LimitesAltura {
  min: number
  max: number
}

/** Limites da altura do vão (cm) das aberturas — a verga vive na parede de 280. */
export function limitesAlturaVao(kind: VistaProKind): LimitesAltura {
  if (kind === 'janela') return { min: 40, max: 160 }
  return { min: 190, max: 260 } // porta e porta_dupla
}

/** Altura de vão padrão do kind (quando item.altura não está salvo). */
export function alturaVaoPadrao(kind: VistaProKind): number {
  return kind === 'janela' ? 110 : 210
}

/** Altura de vão efetiva da abertura: salva quando válida, senão o padrão. */
export function alturaVaoDoItem(it: Pick<VistaProItem, 'kind' | 'altura'>): number {
  const lim = limitesAlturaVao(it.kind)
  if (typeof it.altura === 'number' && Number.isFinite(it.altura))
    return Math.min(lim.max, Math.max(lim.min, it.altura))
  return alturaVaoPadrao(it.kind)
}

/**
 * Redimensiona um item pelos campos da toolbar (cm), clampado nos limites do
 * kind. Aberturas mantêm o CENTRO fixo — a porta/janela continua assentada na
 * parede — e recebem item.altura (altura do vão); móveis mudam w×h ancorados.
 */
export function redimensionarItem(it: VistaProItem, largura: number, altura: number): VistaProItem {
  const lim = limitesTamanho(it.kind)
  const w = Math.min(lim.largMax, Math.max(lim.largMin, largura))
  if (isAbertura(it.kind)) {
    const la = limitesAlturaVao(it.kind)
    const altVao = Math.min(la.max, Math.max(la.min, altura))
    const cx = it.x + it.w / 2
    const cy = it.y + it.h / 2
    return { ...it, x: cx - w / 2, y: cy - it.h / 2, w, altura: altVao }
  }
  const h = Math.min(lim.profMax, Math.max(lim.profMin, altura))
  return { ...it, w, h }
}

const COR_HEX_RE = /^#[0-9a-fA-F]{6}$/

/** Valida (e normaliza para minúsculas) uma cor personalizada de item. */
export function corValida(v: unknown): v is string {
  return typeof v === 'string' && COR_HEX_RE.test(v)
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
  /** Acabamento do piso (material + cor opcional) — aditivo, JSONB. */
  piso?: { material: MaterialPiso; cor?: string }
  /** Acabamento das paredes (material + cor opcional) — aditivo, JSONB. */
  parede?: { material: MaterialParede; cor?: string }
}

/** Paleta de swatches do seletor de cor de item da toolbar (2D e 3D). */
export const VISTA_PRO_CORES_ITEM: { nome: string; valor: string }[] = [
  { nome: 'Grafite', valor: '#334155' },
  { nome: 'Cinza', valor: '#94a3b8' },
  { nome: 'Azul', valor: '#3b82f6' },
  { nome: 'Violeta', valor: '#8b5cf6' },
  { nome: 'Rosa', valor: '#ec4899' },
  { nome: 'Vermelho', valor: '#ef4444' },
  { nome: 'Laranja', valor: '#f97316' },
  { nome: 'Âmbar', valor: '#f59e0b' },
  { nome: 'Verde', valor: '#22c55e' },
  { nome: 'Ciano', valor: '#06b6d4' },
  { nome: 'Marrom', valor: '#92400e' },
  { nome: 'Branco', valor: '#f8fafc' },
]

export const VISTA_PRO_CATEGORIAS = [
  'Aberturas',
  'Escritório',
  'Reunião',
  'Banheiro',
  'Recepção',
  'Copa',
  'Armazenamento',
  'Equipamentos',
  'Sinalização',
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
  // Aberturas: posicionadas sobre paredes
  { kind: 'porta', label: 'Porta', categoria: 'Aberturas', w: 90, h: 8 },
  { kind: 'porta_dupla', label: 'Porta dupla', categoria: 'Aberturas', w: 160, h: 8 },
  { kind: 'janela', label: 'Janela', categoria: 'Aberturas', w: 120, h: 8 },
  // Escritório
  { kind: 'mesa', label: 'Mesa', categoria: 'Escritório', w: 140, h: 70 },
  { kind: 'cadeira', label: 'Cadeira', categoria: 'Escritório', w: 55, h: 55 },
  { kind: 'estacao', label: 'Estação de trabalho', categoria: 'Escritório', w: 160, h: 80 },
  { kind: 'estacao_l', label: 'Estação em L', categoria: 'Escritório', w: 180, h: 180 },
  // Reunião
  { kind: 'mesa_reuniao', label: 'Mesa de reunião', categoria: 'Reunião', w: 240, h: 120 },
  {
    kind: 'mesa_reuniao_grande',
    label: 'Mesa de reunião grande',
    categoria: 'Reunião',
    w: 360,
    h: 150,
  },
  { kind: 'cadeira_reuniao', label: 'Cadeira de reunião', categoria: 'Reunião', w: 50, h: 50 },
  // Escritório — variantes de mesa
  { kind: 'mesa_redonda', label: 'Mesa redonda', categoria: 'Reunião', w: 100, h: 100 },
  { kind: 'mesa_quadrada', label: 'Mesa quadrada', categoria: 'Reunião', w: 80, h: 80 },
  { kind: 'mesa_bistro', label: 'Mesa alta (bistrô)', categoria: 'Reunião', w: 70, h: 70 },
  {
    kind: 'cadeira_escritorio',
    label: 'Cadeira de escritório',
    categoria: 'Escritório',
    w: 60,
    h: 60,
  },
  { kind: 'banqueta', label: 'Banqueta alta', categoria: 'Reunião', w: 40, h: 40 },
  { kind: 'cadeira_estofada', label: 'Cadeira estofada', categoria: 'Recepção', w: 60, h: 60 },
  // Banheiro
  { kind: 'vaso', label: 'Vaso sanitário', categoria: 'Banheiro', w: 40, h: 65 },
  { kind: 'pia', label: 'Pia', categoria: 'Banheiro', w: 55, h: 45 },
  { kind: 'mictorio', label: 'Mictório', categoria: 'Banheiro', w: 35, h: 40 },
  { kind: 'box', label: 'Box de chuveiro', categoria: 'Banheiro', w: 90, h: 90 },
  // Recepção
  { kind: 'balcao', label: 'Balcão de recepção', categoria: 'Recepção', w: 200, h: 70 },
  { kind: 'sofa', label: 'Sofá', categoria: 'Recepção', w: 200, h: 90 },
  { kind: 'poltrona', label: 'Poltrona', categoria: 'Recepção', w: 90, h: 90 },
  { kind: 'televisao', label: 'TV / Painel', categoria: 'Recepção', w: 140, h: 10 },
  // Copa
  { kind: 'pia_copa', label: 'Pia de copa', categoria: 'Copa', w: 120, h: 60 },
  { kind: 'geladeira', label: 'Geladeira', categoria: 'Copa', w: 75, h: 70 },
  { kind: 'micro_ondas', label: 'Micro-ondas', categoria: 'Copa', w: 55, h: 45 },
  // Armazenamento
  { kind: 'armario', label: 'Armário', categoria: 'Armazenamento', w: 100, h: 50 },
  { kind: 'estante', label: 'Estante / prateleira', categoria: 'Armazenamento', w: 120, h: 40 },
  // Equipamentos
  { kind: 'impressora', label: 'Impressora', categoria: 'Equipamentos', w: 50, h: 50 },
  { kind: 'bebedouro', label: 'Bebedouro', categoria: 'Equipamentos', w: 40, h: 40 },
  // Sinalização
  { kind: 'placa', label: 'Placa de sinalização', categoria: 'Sinalização', w: 30, h: 30 },
  {
    kind: 'saida_emergencia',
    label: 'Saída de emergência',
    categoria: 'Sinalização',
    w: 60,
    h: 20,
  },
  // Outros
  { kind: 'planta', label: 'Planta decorativa', categoria: 'Outros', w: 60, h: 60 },
  { kind: 'divisoria', label: 'Divisória', categoria: 'Outros', w: 120, h: 8 },
]

/** Itens que "vivem" sobre a parede (aberturas). */
export function isAbertura(kind: VistaProKind): boolean {
  return kind === 'porta' || kind === 'porta_dupla' || kind === 'janela'
}

/**
 * Formata um comprimento em cm do mundo para a unidade escolhida.
 * O mundo do editor é em centímetros: 1 unidade do mundo = 1 cm real.
 */
export function formatarMedida(cm: number, unidade: 'm' | 'cm'): string {
  if (unidade === 'm')
    return `${(cm / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m`
  return `${Math.round(cm)} cm`
}

export function catalogoPorKind(kind: VistaProKind): VistaProCatalogoItem {
  return VISTA_PRO_CATALOGO.find((c) => c.kind === kind) ?? VISTA_PRO_CATALOGO[0]
}

// --- cores/alturas por categoria (usadas pela camada 3D) ---
export const VISTA_PRO_COR_PAREDE = '#94a3b8'
export const VISTA_PRO_ALTURA_PAREDE = 280 // cm

export const VISTA_PRO_COR_CATEGORIA: Record<VistaProCategoria, string> = {
  Aberturas: '#d97706',
  Escritório: '#3b82f6',
  Reunião: '#8b5cf6',
  Banheiro: '#06b6d4',
  Recepção: '#ec4899',
  Copa: '#f59e0b',
  Armazenamento: '#64748b',
  Equipamentos: '#10b981',
  Sinalização: '#ef4444',
  Outros: '#22c55e',
}

export const VISTA_PRO_ALTURA_CATEGORIA: Record<VistaProCategoria, number> = {
  Aberturas: 210,
  Escritório: 75,
  Reunião: 75,
  Banheiro: 80,
  Recepção: 80,
  Copa: 90,
  Armazenamento: 200,
  Equipamentos: 100,
  Sinalização: 220,
  Outros: 120,
}

export function corCategoria(categoria: VistaProCategoria): string {
  return VISTA_PRO_COR_CATEGORIA[categoria]
}

/** Cor do item no 2D/3D: personalizada (item.cor) quando existente, senão a da categoria. */
export function corDoItem(item: VistaProItem): string {
  return corValida(item.cor) ? item.cor : corCategoria(catalogoPorKind(item.kind).categoria)
}

/** Altura aproximada do item no 3D pela categoria do catálogo. */
export function alturaDoItem(item: VistaProItem): number {
  return VISTA_PRO_ALTURA_CATEGORIA[catalogoPorKind(item.kind).categoria]
}

export function isKind(v: unknown): v is VistaProKind {
  return typeof v === 'string' && (VISTA_PRO_KINDS as readonly string[]).includes(v)
}

/** Ajusta a parede para o comprimento dado (cm), mantendo o ponto inicial (a) fixo. */
export function paredeComComprimento(w: VistaProWall, comprimento: number): VistaProWall {
  const dx = w.x2 - w.x1
  const dy = w.y2 - w.y1
  const len = Math.hypot(dx, dy)
  if (len <= 0 || comprimento <= 0) return w
  const f = comprimento / len
  return { ...w, x2: w.x1 + dx * f, y2: w.y1 + dy * f }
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
  if (
    !(
      typeof o.id === 'string' &&
      isKind(o.kind) &&
      num(o.x) &&
      num(o.y) &&
      num(o.w) &&
      num(o.h) &&
      num(o.rot)
    )
  )
    return false
  // cor personalizada opcional: aceita apenas hex #rrggbb (cor inválida é descartada)
  if ('cor' in o && o.cor !== null && !corValida(o.cor)) return false
  // material opcional: só strings curtas (inválido é descartado)
  if ('material' in o && o.material !== null && typeof o.material !== 'string') return false
  // altura do vão opcional (aberturas): número finito (inválida é descartada)
  if ('altura' in o && o.altura !== null && !num(o.altura)) return false
  return true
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
  let piso: VistaProLayout['piso']
  if (o.piso && typeof o.piso === 'object') {
    const p = o.piso as Record<string, unknown>
    if (isMaterialPiso(p.material))
      piso = { material: p.material, cor: corValida(p.cor) ? p.cor : undefined }
  }
  let parede: VistaProLayout['parede']
  if (o.parede && typeof o.parede === 'object') {
    const p = o.parede as Record<string, unknown>
    if (isMaterialParede(p.material))
      parede = { material: p.material, cor: corValida(p.cor) ? p.cor : undefined }
  }
  const layout: VistaProLayout = { items, walls }
  if (fundo) layout.fundo = fundo
  if (piso) layout.piso = piso
  if (parede) layout.parede = parede
  return layout
}
