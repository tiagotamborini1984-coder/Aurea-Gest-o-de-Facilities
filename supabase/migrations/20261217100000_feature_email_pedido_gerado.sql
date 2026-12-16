-- Feature: 'chamados_email_pedido_gerado' — E-mail de Pedido Gerado.
-- Ao marcar a demanda como 'Pedido Gerado', envia e-mail ao solicitante com o(s)
-- número(s) do Pedido de Compras (PO) extraídos da timeline da tarefa.
--
-- REGRA DE OURO (Tiago): a feature entra no CATÁLOGO apenas — NENHUM vínculo em
-- version_features é criado aqui; quem vincula feature → versão é o Tiago,
-- na tela /admin/versoes.
-- Migração idempotente e apenas aditiva (nenhum dado existente é alterado).
-- Convenção do projeto: backup interno das policies antes de tocar em RLS.

-- 1) Backup interno das policies atuais da tabela nova de log (padrão snapshot_*)
CREATE TABLE IF NOT EXISTS public.snapshot_rls_policies_email_pedido_gerado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_tag text NOT NULL DEFAULT 'pre_email_pedido_gerado_20261217',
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

INSERT INTO public.snapshot_rls_policies_email_pedido_gerado
  (backup_tag, schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check)
SELECT
  'pre_email_pedido_gerado_20261217',
  schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('task_timeline');

-- 2) Feature no catálogo (idempotente — não duplica se já existir)
INSERT INTO public.system_features (feature_key, name, description)
SELECT 'chamados_email_pedido_gerado',
       'E-mail de Pedido Gerado',
       'Ao marcar a demanda como ''Pedido Gerado'', envia e-mail ao solicitante com o(s) número(s) do Pedido de Compras.'
WHERE NOT EXISTS (
  SELECT 1 FROM public.system_features WHERE feature_key = 'chamados_email_pedido_gerado'
);

-- 3) Log de envios (auditoria: tarefa, POs, status do envio, erro se houver)
CREATE TABLE IF NOT EXISTS public.feature_email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  task_number text,
  feature_key text NOT NULL,
  recipient_email text,
  pos_found text[],
  sent boolean NOT NULL DEFAULT false,
  error_message text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.feature_email_logs ENABLE ROW LEVEL SECURITY;

-- 4) RLS: leitura e escrita SOMENTE Master/Admin (usuários comuns não veem logs)
DROP POLICY IF EXISTS feature_email_logs_master_admin ON public.feature_email_logs;
CREATE POLICY feature_email_logs_master_admin ON public.feature_email_logs
  FOR ALL TO authenticated
  USING (
    public.get_user_role() = 'Master'
    OR (
      public.get_user_role() = 'Administrador'
      AND client_id = public.get_user_client_id()
    )
  )
  WITH CHECK (
    public.get_user_role() = 'Master'
    OR (
      public.get_user_role() = 'Administrador'
      AND client_id = public.get_user_client_id()
    )
  );

-- 5) Índice de consulta (por tarefa e por cliente)
CREATE INDEX IF NOT EXISTS idx_feature_email_logs_task_id ON public.feature_email_logs (task_id);
CREATE INDEX IF NOT EXISTS idx_feature_email_logs_client_id ON public.feature_email_logs (client_id);
