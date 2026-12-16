import { supabase } from '@/lib/supabase/client'

// Arquitetura de Features e Versões (v0.0.1927).
// O catálogo de features (system_features) nasce VAZIO: features entram quando
// implementadas em código — nunca criadas por esta tela (leitura-only).
// REGRA DE OURO: tudo que existe hoje é BASE COMUM, presente em todas as
// versões sem gate; version_id null em clients = só base comum.

export type SystemFeature = {
  id: string
  feature_key: string
  name: string
  description: string | null
  created_at: string
}

export type SystemVersion = {
  id: string
  name: string
  description: string | null
  is_active: boolean
  created_at: string
}

export type VersionFeature = {
  id: string
  version_id: string
  feature_id: string
  created_at: string
}

export type VersionWithFeatures = SystemVersion & { feature_ids: string[] }

export const featuresVersionsService = {
  async listFeatures(): Promise<SystemFeature[]> {
    const { data, error } = await supabase.from('system_features').select('*').order('name')
    if (error) throw error
    return (data || []) as SystemFeature[]
  },

  async listVersions(): Promise<SystemVersion[]> {
    const { data, error } = await supabase.from('system_versions').select('*').order('name')
    if (error) throw error
    return (data || []) as SystemVersion[]
  },

  async listVersionFeatures(): Promise<VersionFeature[]> {
    const { data, error } = await supabase.from('version_features').select('*')
    if (error) throw error
    return (data || []) as VersionFeature[]
  },

  async createVersion(input: {
    name: string
    description: string | null
    is_active: boolean
  }): Promise<SystemVersion> {
    const { data, error } = await supabase
      .from('system_versions')
      .insert({ name: input.name, description: input.description, is_active: input.is_active })
      .select('*')
      .single()
    if (error) throw error
    return data as SystemVersion
  },

  async updateVersion(
    id: string,
    input: { name: string; description: string | null; is_active: boolean },
  ): Promise<void> {
    const { error } = await supabase
      .from('system_versions')
      .update({ name: input.name, description: input.description, is_active: input.is_active })
      .eq('id', id)
    if (error) throw error
  },

  // Substitui o conjunto de features da versão (checkboxes da aba Versões).
  async setVersionFeatures(versionId: string, featureIds: string[]): Promise<void> {
    const existing = await supabase.from('version_features').delete().eq('version_id', versionId)
    if (existing.error) throw existing.error
    if (featureIds.length === 0) return
    const { error } = await supabase
      .from('version_features')
      .insert(featureIds.map((feature_id) => ({ version_id: versionId, feature_id })))
    if (error) throw error
  },
}
