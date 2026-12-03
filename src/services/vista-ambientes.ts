import { supabase } from '@/lib/supabase/client'

/**
 * Aurea Vista — BETA INTERNA. Serviço de dados dos ambientes.
 * Posições dos itens em PERCENTUAL da imagem (0–100) para funcionar em
 * qualquer tamanho de tela e no layout de impressão.
 */

export const VISTA_FOTO_BUCKET = 'vista-fotos'
export const VISTA_FOTO_MAX_BYTES = 10 * 1024 * 1024 // 10 MB
export const VISTA_FOTO_ACCEPTED = ['image/jpeg', 'image/jpg', 'image/png']

export type VistaForma = 'circulo' | 'retangulo'

export interface VistaAmbiente {
  id: string
  client_id: string
  plant_id: string | null
  nome: string
  foto_path: string
  criado_por: string | null
  created_at: string
  updated_at: string
}

export interface VistaItem {
  id: string
  ambiente_id: string
  client_id: string
  tipo_item: string
  rotulo: string
  cor: string
  forma: VistaForma
  x: number
  y: number
  largura: number
  altura: number
  rotacao: number
}

export interface VistaItemBiblioteca {
  id: string
  client_id: string
  tipo_item: string
  rotulo: string
  cor: string
  forma: VistaForma
}

/** Itens de exemplo para pré-popular a biblioteca de um cliente novo. */
export const VISTA_BIBLIOTECA_PADRAO: Omit<VistaItemBiblioteca, 'id' | 'client_id'>[] = [
  { tipo_item: 'mesa', rotulo: 'Mesa', cor: '#a16207', forma: 'retangulo' },
  { tipo_item: 'cadeira', rotulo: 'Cadeira', cor: '#78716c', forma: 'circulo' },
  { tipo_item: 'extintor', rotulo: 'Extintor', cor: '#dc2626', forma: 'circulo' },
  { tipo_item: 'armario', rotulo: 'Armário', cor: '#0f766e', forma: 'retangulo' },
  { tipo_item: 'maquina', rotulo: 'Máquina', cor: '#1d4ed8', forma: 'retangulo' },
  { tipo_item: 'porta', rotulo: 'Porta', cor: '#92400e', forma: 'retangulo' },
  { tipo_item: 'inspecao', rotulo: 'Ponto de inspeção', cor: '#16a34a', forma: 'circulo' },
]

export function isFotoValida(file: File): string | null {
  if (!VISTA_FOTO_ACCEPTED.includes(file.type)) {
    return 'Formato inválido. Use uma foto JPEG ou PNG.'
  }
  if (file.size > VISTA_FOTO_MAX_BYTES) {
    return 'Foto muito grande. O limite é 10 MB.'
  }
  return null
}

function fotoPath(clientId: string, ambienteId: string, fileName: string): string {
  const ext = fileName.toLowerCase().endsWith('.png') ? 'png' : 'jpg'
  return `${clientId}/${ambienteId}/foto.${ext}`
}

/** Upload da foto do ambiente (substitui a anterior, upsert). */
export async function uploadFoto(
  clientId: string,
  ambienteId: string,
  file: File,
): Promise<string> {
  const path = fotoPath(clientId, ambienteId, file.name)
  const { error } = await supabase.storage
    .from(VISTA_FOTO_BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error
  return path
}

/** URL assinada para RENDERIZAR a foto (bucket privado, nunca URL pública). */
export async function criarUrlAssinada(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(VISTA_FOTO_BUCKET)
    .createSignedUrl(path, 60 * 60)
  if (error || !data) return null
  return data.signedUrl
}

export async function listarAmbientes(clientId?: string | null): Promise<VistaAmbiente[]> {
  let q = supabase.from('vista_ambientes').select('*').order('created_at', { ascending: false })
  if (clientId) q = q.eq('client_id', clientId)
  const { data, error } = await q
  if (error) throw error
  return (data || []) as VistaAmbiente[]
}

export async function obterAmbiente(id: string): Promise<VistaAmbiente | null> {
  const { data, error } = await supabase
    .from('vista_ambientes')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return (data as VistaAmbiente) || null
}

export interface NovoAmbienteInput {
  client_id: string
  plant_id: string | null
  nome: string
  foto: File
}

export async function criarAmbiente(input: NovoAmbienteInput): Promise<VistaAmbiente> {
  const { data, error } = await supabase
    .from('vista_ambientes')
    .insert({
      client_id: input.client_id,
      plant_id: input.plant_id,
      nome: input.nome,
      foto_path: '', // preenchido logo depois, pelo upload da foto
    })
    .select('*')
    .single()
  if (error) throw error
  const ambiente = data as VistaAmbiente

  try {
    const fotoPathSalvo = await uploadFoto(input.client_id, ambiente.id, input.foto)
    const { data: atualizado, error: errUpd } = await supabase
      .from('vista_ambientes')
      .update({ foto_path: fotoPathSalvo })
      .eq('id', ambiente.id)
      .select('*')
      .single()
    if (errUpd) throw errUpd
    return atualizado as VistaAmbiente
  } catch (e) {
    // Falhou o upload: não deixa ambiente órfão sem foto (nome único, best-effort).
    await supabase.from('vista_ambientes').delete().eq('id', ambiente.id)
    throw e
  }
}

export async function salvarItens(
  ambiente: Pick<VistaAmbiente, 'id' | 'client_id'>,
  itens: Omit<VistaItem, 'id' | 'ambiente_id' | 'client_id'>[],
): Promise<void> {
  const ambienteId = ambiente.id
  // Layout inteiro por vez: apaga os itens do ambiente e reinsere o estado atual
  // do editor (transação lógica simples; quantidade é pequena, dezenas).
  const del = await supabase.from('vista_itens').delete().eq('ambiente_id', ambienteId)
  if (del.error) throw del.error
  if (itens.length === 0) return
  const { error } = await supabase.from('vista_itens').insert(
    itens.map((i) => ({
      ambiente_id: ambienteId,
      client_id: ambiente.client_id,
      tipo_item: i.tipo_item,
      rotulo: i.rotulo,
      cor: i.cor,
      forma: i.forma,
      x: i.x,
      y: i.y,
      largura: i.largura,
      altura: i.altura,
      rotacao: i.rotacao,
    })),
  )
  if (error) throw error
}

export async function listarItens(ambienteId: string): Promise<VistaItem[]> {
  const { data, error } = await supabase
    .from('vista_itens')
    .select('*')
    .eq('ambiente_id', ambienteId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []) as VistaItem[]
}

export async function listarBiblioteca(clientId?: string | null): Promise<VistaItemBiblioteca[]> {
  let q = supabase.from('vista_itens_biblioteca').select('*').order('rotulo')
  if (clientId) q = q.eq('client_id', clientId)
  const { data, error } = await q
  if (error) throw error
  return (data || []) as VistaItemBiblioteca[]
}

/** Garante que a biblioteca do cliente exista (pré-populada na primeira visita). */
export async function garantirBiblioteca(
  clientId: string,
  criadoPor: string | null,
): Promise<VistaItemBiblioteca[]> {
  const existentes = await listarBiblioteca(clientId)
  if (existentes.length > 0) return existentes
  const { error } = await supabase.from('vista_itens_biblioteca').insert(
    VISTA_BIBLIOTECA_PADRAO.map((i) => ({
      client_id: clientId,
      tipo_item: i.tipo_item,
      rotulo: i.rotulo,
      cor: i.cor,
      forma: i.forma,
      criado_por: criadoPor,
    })),
  )
  // Corrida benigna: se outro perfil populou primeiro, seguir com os existentes.
  if (error) {
    const deNovo = await listarBiblioteca(clientId)
    if (deNovo.length > 0) return deNovo
    throw error
  }
  return listarBiblioteca(clientId)
}

export async function adicionarItemBiblioteca(
  clientId: string,
  item: Omit<VistaItemBiblioteca, 'id' | 'client_id'>,
): Promise<VistaItemBiblioteca> {
  const { data, error } = await supabase
    .from('vista_itens_biblioteca')
    .insert({ client_id: clientId, ...item })
    .select('*')
    .single()
  if (error) throw error
  return data as VistaItemBiblioteca
}

export async function removerItemBiblioteca(id: string): Promise<void> {
  const { error } = await supabase.from('vista_itens_biblioteca').delete().eq('id', id)
  if (error) throw error
}

export async function excluirAmbiente(id: string): Promise<void> {
  const { error } = await supabase.from('vista_ambientes').delete().eq('id', id)
  if (error) throw error
  // Best-effort: limpar a foto do storage (a linha já saiu, a policy cobria antes).
  const { data } = await supabase.storage.from(VISTA_FOTO_BUCKET).list(`${id}`)
  if (data && data.length > 0) {
    await supabase.storage.from(VISTA_FOTO_BUCKET).remove(data.map((o) => `${id}/${o.name}`))
  }
}
