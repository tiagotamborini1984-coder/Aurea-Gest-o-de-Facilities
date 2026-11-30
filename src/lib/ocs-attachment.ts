import { supabase } from '@/lib/supabase/client'

/**
 * Evidência fotográfica (JPEG/PNG) da OCS — mesmo padrão do anexo de HE:
 * bucket PRIVADO `ocs-evidencias`, um objeto por OCS (pasta = ocs_id).
 * Visibilidade garantida por policies de storage escopadas por client_id.
 */

export const OCS_EVIDENCIA_BUCKET = 'ocs-evidencias'
/** Limite razoável de tamanho (mesmo teto do anexo de HE). */
export const OCS_EVIDENCIA_MAX_BYTES = 10 * 1024 * 1024 // 10 MB
export const OCS_EVIDENCIA_ACCEPTED = ['image/jpeg', 'image/jpg', 'image/png']

export function isEvidenciaValida(file: File): string | null {
  if (!OCS_EVIDENCIA_ACCEPTED.includes(file.type)) {
    return 'Formato inválido. Use uma foto JPEG ou PNG.'
  }
  if (file.size > OCS_EVIDENCIA_MAX_BYTES) {
    return 'Foto muito grande. O limite é 10 MB.'
  }
  return null
}

/** Caminho do objeto: pasta = ocs_id (as policies identificam a OCS pela pasta). */
export function evidenciaPath(ocsId: string, fileName: string) {
  const ext = fileName.toLowerCase().endsWith('.png') ? 'png' : 'jpg'
  return `${ocsId}/evidencia.${ext}`
}

/** Faz upload da foto, substituindo qualquer evidência anterior da OCS. */
export async function uploadEvidencia(ocsId: string, file: File): Promise<string> {
  const path = evidenciaPath(ocsId, file.name)
  const { error } = await supabase.storage
    .from(OCS_EVIDENCIA_BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error
  return path
}

export async function removerEvidencia(path: string): Promise<void> {
  const { error } = await supabase.storage.from(OCS_EVIDENCIA_BUCKET).remove([path])
  if (error) throw error
}

/**
 * URL assinada de curta duração para RENDERIZAR a foto (detalhe e relatório
 * impresso). O bucket é privado: nenhuma URL pública é exposta.
 */
export async function criarUrlAssinada(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(OCS_EVIDENCIA_BUCKET)
    .createSignedUrl(path, 60 * 60)
  if (error || !data) return null
  return data.signedUrl
}
