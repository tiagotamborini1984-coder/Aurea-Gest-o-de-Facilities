// Tipos e utilitários de MATERIAL do Aurea Vista Pro — aditivos (JSONB do
// layout/item, sem migração). Layout ganha `piso` e `parede` opcionais; item
// ganha `material` opcional. Módulo puro (testável), consumido pelo 2D e 3D.
import type { VistaProLayout } from './vista-pro-model'

export type MaterialItem = 'madeira' | 'aluminio' | 'vidro' | 'metal' | 'tecido' | 'laca'

export const MATERIAIS_ITEM: { valor: MaterialItem; nome: string }[] = [
  { valor: 'madeira', nome: 'Madeira' },
  { valor: 'aluminio', nome: 'Alumínio' },
  { valor: 'vidro', nome: 'Vidro' },
  { valor: 'metal', nome: 'Metal' },
  { valor: 'tecido', nome: 'Tecido' },
  { valor: 'laca', nome: 'Laca' },
]

export function isMaterialItem(v: unknown): v is MaterialItem {
  return typeof v === 'string' && MATERIAIS_ITEM.some((m) => m.valor === v)
}

export type MaterialPiso =
  | 'madeira'
  | 'porcelanato_claro'
  | 'porcelanato_escuro'
  | 'carpete'
  | 'concreto'

export const MATERIAIS_PISO: { valor: MaterialPiso; nome: string }[] = [
  { valor: 'madeira', nome: 'Madeira' },
  { valor: 'porcelanato_claro', nome: 'Porcelanato claro' },
  { valor: 'porcelanato_escuro', nome: 'Porcelanato escuro' },
  { valor: 'carpete', nome: 'Carpete' },
  { valor: 'concreto', nome: 'Concreto' },
]

export function isMaterialPiso(v: unknown): v is MaterialPiso {
  return typeof v === 'string' && MATERIAIS_PISO.some((m) => m.valor === v)
}

export type MaterialParede = 'lisa' | 'concreto' | 'tijolo_pintado'

export const MATERIAIS_PAREDE: { valor: MaterialParede; nome: string }[] = [
  { valor: 'lisa', nome: 'Lisa' },
  { valor: 'concreto', nome: 'Concreto' },
  { valor: 'tijolo_pintado', nome: 'Tijolo pintado' },
]

export function isMaterialParede(v: unknown): v is MaterialParede {
  return typeof v === 'string' && MATERIAIS_PAREDE.some((m) => m.valor === v)
}

// --- aparência derivada (2D e 3D) ---

export interface AparenciaMaterial {
  /** cor base das faces (rgb css) */
  base: string
  /** opacidade (vidro translúcido) */
  opacidade: number
  /** textura sugerida por cima da face */
  textura: 'nenhuma' | 'veios' | 'fibra'
  /** brilho especular (metal/laca) */
  brilho: boolean
}

const clampa = (v: number) => Math.max(0, Math.min(255, Math.round(v)))

function paraRgb(hex: string): [number, number, number] | null {
  const m = hex.match(/^#([0-9a-f]{6})$/i)
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** rgba(r,g,b,a) a partir de hex + alpha (para texturas e vidro). */
export function comAlpha(hex: string, alpha: number): string {
  const rgb = paraRgb(hex)
  if (!rgb) return hex
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`
}

/** Escurece uma cor css (hex ou rgb()) por um fator. */
export function escurecerCor(cor: string, fator: number): string {
  const m = cor.match(/^rgba?\((\d+),(\d+),(\d+)/)
  if (m) {
    return `rgb(${clampa(+m[1] * fator)},${clampa(+m[2] * fator)},${clampa(+m[3] * fator)})`
  }
  const rgb = paraRgb(cor)
  if (!rgb) return cor
  return `rgb(${clampa(rgb[0] * fator)},${clampa(rgb[1] * fator)},${clampa(rgb[2] * fator)})`
}

/** Material típico do item quando ele não tem material salvo. */
const MATERIAL_PADRAO: Record<string, MaterialItem> = {
  porta: 'madeira',
  porta_dupla: 'madeira',
  janela: 'vidro',
  sofa: 'tecido',
  poltrona: 'tecido',
  box: 'vidro',
  geladeira: 'metal',
  mesa: 'madeira',
  mesa_reuniao: 'madeira',
  armario: 'laca',
  estante: 'laca',
}

/** Material efetivo do item: salvo quando válido, senão o típico do kind. */
export function materialDoItem(it: { kind: string; material?: string }): MaterialItem {
  if (it.material && isMaterialItem(it.material)) return it.material
  return MATERIAL_PADRAO[it.kind] ?? 'laca'
}

/** Materiais que o seletor oferece: aberturas (madeira/alumínio/vidro) ou gerais. */
export function materiaisParaKind(kind: string): { valor: MaterialItem; nome: string }[] {
  const abertura = kind === 'porta' || kind === 'porta_dupla' || kind === 'janela'
  return abertura
    ? MATERIAIS_ITEM.filter(
        (m) => m.valor !== 'metal' && m.valor !== 'tecido' && m.valor !== 'laca',
      )
    : MATERIAIS_ITEM.filter((m) => m.valor !== 'aluminio')
}

/** Aparência derivada do material + cor: cada material dá o seu caráter. */
export function aparencia(cor: string, material: MaterialItem): AparenciaMaterial {
  const rgb = paraRgb(cor) ?? [148, 163, 184]
  const media = (rgb[0] + rgb[1] + rgb[2]) / 3
  switch (material) {
    case 'madeira': {
      // puxa ao âmbar: R dominante, azul reduzido
      const r = clampa(rgb[0] * 0.85 + 38)
      const g = clampa(rgb[1] * 0.72 + 20)
      const b = clampa(rgb[2] * 0.55)
      return { base: `rgb(${r},${g},${b})`, opacidade: 1, textura: 'veios', brilho: false }
    }
    case 'aluminio':
    case 'metal': {
      // dessatura em direção ao cinza claro (metálico)
      const c = media * 0.35 + 150
      return {
        base: `rgb(${clampa(c)},${clampa(c + 3)},${clampa(c + 7)})`,
        opacidade: 1,
        textura: 'nenhuma',
        brilho: true,
      }
    }
    case 'vidro': {
      // azul claro translúcido (como a janela de sempre)
      const r = clampa(rgb[0] * 0.25 + 150)
      const g = clampa(rgb[1] * 0.35 + 205)
      const b = clampa(rgb[2] * 0.3 + 245)
      return { base: `rgb(${r},${g},${b})`, opacidade: 0.4, textura: 'nenhuma', brilho: false }
    }
    case 'tecido': {
      // fosco: dessatura e escurece um pouco
      const r = clampa(media * 0.45 + rgb[0] * 0.55 - 8)
      const g = clampa(media * 0.45 + rgb[1] * 0.55 - 8)
      const b = clampa(media * 0.45 + rgb[2] * 0.55 - 10)
      return { base: `rgb(${r},${g},${b})`, opacidade: 1, textura: 'fibra', brilho: false }
    }
    case 'laca':
    default: {
      // cor fiel levemente clareada (acabamento liso e brilhante)
      const r = clampa(rgb[0] * 0.9 + 18)
      const g = clampa(rgb[1] * 0.9 + 18)
      const b = clampa(rgb[2] * 0.9 + 18)
      return { base: `rgb(${r},${g},${b})`, opacidade: 1, textura: 'nenhuma', brilho: true }
    }
  }
}

/** Cor de uma parte secundária do item (pés, frisos) — deriva da base. */
export function corParte(cor: string, material: MaterialItem, fator: number): string {
  return escurecerCor(aparencia(cor, material).base, fator)
}

// --- piso/paredes do layout ---

/** Tom padrão do piso por material (sem cor salva). */
export function corPiso(material: MaterialPiso): string {
  switch (material) {
    case 'madeira':
      return '#c8a27a'
    case 'porcelanato_claro':
      return '#e2e8f0'
    case 'porcelanato_escuro':
      return '#475569'
    case 'carpete':
      return '#8d99ae'
    case 'concreto':
      return '#b8bcc2'
  }
}

export function pisoDoLayout(l: Pick<VistaProLayout, 'piso'>): {
  material: MaterialPiso
  cor?: string
} {
  if (!l.piso || !isMaterialPiso(l.piso.material)) return { material: 'porcelanato_claro' }
  return { material: l.piso.material, cor: l.piso.cor }
}

export function paredeDoLayout(l: Pick<VistaProLayout, 'parede'>): {
  material: MaterialParede
  cor?: string
} {
  if (!l.parede || !isMaterialParede(l.parede.material)) return { material: 'lisa' }
  return { material: l.parede.material, cor: l.parede.cor }
}
