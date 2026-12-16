-- Arquitetura de Features e Versões do Aurea (decisões do Tiago, papel Master)
-- REGRA DE OURO: tudo que existe hoje é BASE COMUM — o catálogo de features
-- (system_features) nasce VAZIO e nenhuma versão é semeada (seed vazio).
-- Escopo da migração (nenhum dado existente é alterado ou apagado):
--   1) Backup interno das policies atuais (padrão snapshot_* do projeto);
--   2) Tabelas system_features, system_versions, version_features;
--   3) Coluna aditiva clients.version_id (FK → system_versions, ON DELETE SET NULL);
--   4) RLS nas 3 tabelas novas: leitura e escrita SOMENTE para papel Master.
-- clients.version_id herda as policies existentes de clients (nenhuma policy nova).
-- O gatilho guard_prevent_mass_delete nas tabelas críticas não é afetado.

-- 1) Backup das policies atuais (padrão snapshot_* — somente leitura/INSERT)
CREATE TABLE IF NOT EXISTS public.snapshot_rls_policies_features_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_tag text NOT NULL DEFAULT 'pre_features_versions_20261204',
  schemaname text,
  tablename text,
  policyname text,
  permissive text,
  roles text[],
  cmd text,
  qual text,
  with_check text,
  created_at timestamptz DEFAULT now()
);

INSERT INTO public.snapshot_rls_policies_features_versions
  (backup_tag, schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check)
SELECT
  'pre_features_versions_20261204',
  schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('clients', 'profiles');

-- 2) Catálogo de features (nasce VAZIO — features entram quando implementadas em código)
CREATE TABLE IF NOT EXISTS public.system_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_key text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Versões contratáveis (nasce VAZIO — o Tiago cria pela tela /admin/versoes)
CREATE TABLE IF NOT EXISTS public.system_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4) Vínculo versão ↔ feature
CREATE TABLE IF NOT EXISTS public.version_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.system_versions(id) ON DELETE CASCADE,
  feature_id uuid NOT NULL REFERENCES public.system_features(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT version_features_version_feature_key UNIQUE (version_id, feature_id)
);

-- 5) Coluna aditiva em clients (null = só base comum; não mexe em clients.modules)
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS version_id uuid REFERENCES public.system_versions(id)
  ON DELETE SET NULL;

-- 6) RLS: leitura e escrita SOMENTE Master (não-Master não lê nada dessas tabelas)
ALTER TABLE public.system_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.version_features ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS features_master_all ON public.system_features;
CREATE POLICY features_master_all ON public.system_features
  FOR ALL TO authenticated
  USING (public.get_user_role() = 'Master')
  WITH CHECK (public.get_user_role() = 'Master');

DROP POLICY IF EXISTS versions_master_all ON public.system_versions;
CREATE POLICY versions_master_all ON public.system_versions
  FOR ALL TO authenticated
  USING (public.get_user_role() = 'Master')
  WITH CHECK (public.get_user_role() = 'Master');

DROP POLICY IF EXISTS version_features_master_all ON public.version_features;
CREATE POLICY version_features_master_all ON public.version_features
  FOR ALL TO authenticated
  USING (public.get_user_role() = 'Master')
  WITH CHECK (public.get_user_role() = 'Master');
