-- FASE 1 — Infraestrutura multi-tenant do Agente WhatsApp do Aurea (INERTE)
-- Nenhum comportamento novo para usuários finais. Nenhuma feature no catálogo.
-- Escopo da migração (nenhum dado existente é alterado ou apagado):
--   1) Backup interno das policies atuais das tabelas tocadas (padrão snapshot_*);
--   2) Tabela client_whatsapp_config (1 config por empresa, segredos criptografados,
--      agent_code único para roteamento do webhook, is_active default false);
--   3) Tabela wa_message_log (auditoria de mensagens — já prevendo a fase 2);
--   4) RLS: client_whatsapp_config lê/escreve SOMENTE Master (padrão features_master_all);
--      wa_message_log lê Master/Admin (escopo por tenant; Master vê tudo).
-- Segredos (wa_access_token, ai_api_key) são criptografados AES-256-GCM pela edge
-- function wa-admin (chave no secret CREDENTIALS_ENCRYPTION_KEY) — nunca retornados
-- em claro ao frontend; a tela mostra apenas máscara.

-- 1) Backup das policies atuais (padrão snapshot_* — somente leitura/INSERT)
CREATE TABLE IF NOT EXISTS public.snapshot_rls_policies_whatsapp_agent (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_tag text NOT NULL DEFAULT 'pre_whatsapp_agent_20261218',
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

INSERT INTO public.snapshot_rls_policies_whatsapp_agent
  (backup_tag, schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check)
SELECT
  'pre_whatsapp_agent_20261218',
  schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('clients', 'profiles');

-- 2) Configuração WhatsApp por empresa (nasce vazia — configurada pela tela Master)
CREATE TABLE IF NOT EXISTS public.client_whatsapp_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  wa_phone_number_id text,
  wa_business_account_id text,
  wa_access_token text,            -- criptografado (AES-256-GCM, CREDENTIALS_ENCRYPTION_KEY)
  ai_provider text CHECK (ai_provider IN ('openai', 'gemini') OR ai_provider IS NULL),
  ai_api_key text,                 -- criptografado (AES-256-GCM, CREDENTIALS_ENCRYPTION_KEY)
  ai_model text,
  agent_code text NOT NULL,        -- código de roteamento do webhook, único, amigável p/ URL
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_whatsapp_config_client_id_key UNIQUE (client_id),
  CONSTRAINT client_whatsapp_config_agent_code_key UNIQUE (agent_code)
);

CREATE INDEX IF NOT EXISTS idx_client_whatsapp_config_agent_code
  ON public.client_whatsapp_config (agent_code);

-- 3) Log de mensagens WhatsApp (auditoria — usado na fase 2)
CREATE TABLE IF NOT EXISTS public.wa_message_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  direction text NOT NULL CHECK (direction IN ('in', 'out')),
  wa_from text,
  wa_to text,
  body text,
  message_id text,
  status text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wa_message_log_client_created
  ON public.wa_message_log (client_id, created_at DESC);

-- 4) RLS
ALTER TABLE public.client_whatsapp_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wa_message_log ENABLE ROW LEVEL SECURITY;

-- client_whatsapp_config: SOMENTE Master lê/escreve (não-Master não lê nada)
DROP POLICY IF EXISTS whatsapp_config_master_all ON public.client_whatsapp_config;
CREATE POLICY whatsapp_config_master_all ON public.client_whatsapp_config
  FOR ALL TO authenticated
  USING (public.get_user_role() = 'Master')
  WITH CHECK (public.get_user_role() = 'Master');

-- wa_message_log: Master vê tudo; Admin vê só o próprio tenant
DROP POLICY IF EXISTS wa_message_log_master_admin ON public.wa_message_log;
CREATE POLICY wa_message_log_master_admin ON public.wa_message_log
  FOR ALL TO authenticated
  USING (
    public.get_user_role() = 'Master'
    OR (
      public.get_user_role() IN ('Administrador', 'Gestor')
      AND client_id = public.get_user_client_id()
    )
  )
  WITH CHECK (
    public.get_user_role() = 'Master'
    OR (
      public.get_user_role() IN ('Administrador', 'Gestor')
      AND client_id = public.get_user_client_id()
    )
  );

-- Comentários de documentação
COMMENT ON TABLE public.client_whatsapp_config IS
  'FASE 1 Agente WhatsApp: configuração por empresa (Master-only). Segredos criptografados; agent_code roteia o webhook.';
COMMENT ON TABLE public.wa_message_log IS
  'FASE 1 Agente WhatsApp: log de mensagens in/out por tenant (Master/Admin de leitura).';
