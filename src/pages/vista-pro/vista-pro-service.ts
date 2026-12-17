import { supabase } from '@/lib/supabase/client'
import { layoutVazio, parseLayout, type VistaProLayout } from './vista-pro-model'

export const VISTA_PRO_BUCKET = 'vista-pro-fundos'
const TABELA = 'vista_pro_plantas'
const COLUNAS = 'id, client_id, nome, fundo_path, layout, updated_at'

export interface VistaProPlanta {
  id: string
  client_id: string
  nome: string
  fundo_path: string | null
  layout: VistaProLayout
  updated_at: string
}

function tabela() {
  return (supabase as any).from(TABELA)
}

function normalizar(row: any): VistaProPlanta {
  return {
    id: row.id,
    client_id: row.client_id,
    nome: row.nome,
    fundo_path: row.fundo_path ?? null,
    layout: parseLayout(row.layout),
    updated_at: row.updated_at,
  }
}

function checar(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

// Lê a dimensão de uma imagem local (usada ao enviar o fundo).
function medirImagemArquivo(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ w: img.naturalWidth, h: img.naturalHeight })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Não foi possível ler a imagem.'))
    }
    img.src = url
  })
}

// Todas as consultas filtram por client_id; o RLS da tabela e do bucket
// também isola por tenant e exige a feature aurea_vista_pro.
export const vistaProService = {
  async listar(clientId: string): Promise<VistaProPlanta[]> {
    const { data, error } = await tabela().select(COLUNAS).eq('client_id', clientId).order('nome')
    checar(error)
    return (data ?? []).map(normalizar)
  },

  async criar(clientId: string, nome: string): Promise<VistaProPlanta> {
    const { data, error } = await tabela()
      .insert({ client_id: clientId, nome, layout: layoutVazio() })
      .select(COLUNAS)
      .single()
    checar(error)
    return normalizar(data)
  },

  async renomear(id: string, clientId: string, nome: string): Promise<void> {
    const { error } = await tabela().update({ nome }).eq('id', id).eq('client_id', clientId)
    checar(error)
  },

  async duplicar(origem: VistaProPlanta, nome: string): Promise<VistaProPlanta> {
    const { data, error } = await tabela()
      .insert({
        client_id: origem.client_id,
        nome,
        fundo_path: origem.fundo_path,
        layout: origem.layout,
      })
      .select(COLUNAS)
      .single()
    checar(error)
    return normalizar(data)
  },

  async excluir(id: string, clientId: string): Promise<void> {
    const { error } = await tabela().delete().eq('id', id).eq('client_id', clientId)
    checar(error)
  },

  async salvar(
    id: string,
    clientId: string,
    layout: VistaProLayout,
    fundoPath: string | null,
  ): Promise<VistaProPlanta> {
    const { data, error } = await tabela()
      .update({ layout, fundo_path: fundoPath })
      .eq('id', id)
      .eq('client_id', clientId)
      .select(COLUNAS)
      .single()
    checar(error)
    return normalizar(data)
  },

  // Lê a dimensão natural de uma imagem de fundo (proporção ao renderizar).
  async medirImagem(file: File): Promise<{ w: number; h: number }> {
    return medirImagemArquivo(file)
  },

  // Caminho: <client_id>/<uuid>-<arquivo>. A pasta de primeiro nível é o tenant.
  async enviarFundo(clientId: string, file: File): Promise<string> {
    const seguro = file.name.replace(/[^\w.-]/g, '_')
    const path = `${clientId}/${crypto.randomUUID()}-${seguro}`
    const { error } = await supabase.storage
      .from(VISTA_PRO_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false })
    checar(error)
    return path
  },

  async urlFundo(path: string): Promise<string> {
    const { data, error } = await supabase.storage
      .from(VISTA_PRO_BUCKET)
      .createSignedUrl(path, 3600)
    checar(error)
    if (!data) throw new Error('Imagem de fundo indisponível.')
    return data.signedUrl
  },
}
