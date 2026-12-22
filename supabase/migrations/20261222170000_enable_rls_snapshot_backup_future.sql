-- v0.0.1952 — correção do alerta Supabase `rls_disabled_in_public`
-- ("Table publicly accessible — anyone with your project URL can read, edit
--  and delete all data because Row-Level Security is not enabled")
--
-- Tabelas de backup interno criadas por migrações recentes e que escaparam da
-- migração genérica one-shot 20261117180000 (v0.0.1880), que só cobriu as
-- backup_*/snapshot_* existentes naquela data:
--   public.snapshot_rls_policies_email_pedido_gerado
--   public.snapshot_rls_policies_features_versions
--   public.snapshot_rls_policies_whatsapp_agent
--   public.snapshot_system_features_vista_pro_20261220
--
-- Padrão EXATO da policy `snapshot_read_auth` da v0.0.1880 (confirmado no
-- pg_policies das tabelas já protegidas):
--   FOR SELECT TO authenticated
--   USING (get_user_role() = ANY (ARRAY['Master'::text, 'Administrador'::text]))
--
-- ADITIVO: nenhum dado é alterado, nenhuma policy/tabela existente é tocada.
-- RLS sem policy = zero linhas para anon/authenticated; a policy permite a
-- leitura apenas por Master/Administrador, igual às demais snapshot_*.

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relrowsecurity = false
      AND (c.relname LIKE 'backup_%' OR c.relname LIKE 'snapshot_%')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.table_name);

    EXECUTE format('DROP POLICY IF EXISTS snapshot_read_auth ON public.%I', t.table_name);
    EXECUTE format(
      'CREATE POLICY snapshot_read_auth ON public.%I FOR SELECT TO authenticated USING (get_user_role() = ANY (ARRAY[''Master''::text, ''Administrador''::text]))',
      t.table_name
    );

    RAISE NOTICE 'RLS habilitado em %', t.table_name;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- Cobertura futura (parte 2 do pedido): a 20261117180000 era one-shot — toda
-- tabela snapshot_*/backup_* criada DEPOIS dela nascia sem RLS e reabria o
-- alerta (foi o que aconteceu com estas 4). Um EVENT TRIGGER resolve de forma
-- segura e sem tocar em nada existente:
--   * dispara apenas em CREATE TABLE / CREATE TABLE AS;
--   * liga RLS + policy só-Master/Admin apenas em tabelas cujo nome casa com
--     backup_% ou snapshot_% (a convenção já estabelecida no projeto);
--   * QUALQUER erro interno é convertido em WARNING (não re-raizado), então o
--     trigger NUNCA bloqueia ou reverte uma migração/aplicação de DDL;
--   * tabelas fora do padrão (dados da aplicação) não são afetadas em nada.
-- Alternativa descartada: reexecutar a varredura pg_class em migrações futuras
-- pontuais — depende de alguém lembrar; o event trigger cobre sozinho.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_rls_snapshot_backup()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  cmd record;
BEGIN
  IF TG_TAG NOT IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO') THEN
    RETURN;
  END IF;

  BEGIN
    FOR cmd IN
      SELECT c.relname
      FROM pg_event_trigger_ddl_commands() AS d
      JOIN pg_class c ON c.oid = d.objid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE d.object_type = 'table'
        AND n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relrowsecurity = false
        AND (c.relname LIKE 'backup_%' OR c.relname LIKE 'snapshot_%')
    LOOP
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', cmd.relname);
      EXECUTE format(
        'CREATE POLICY snapshot_read_auth ON public.%I FOR SELECT TO authenticated USING (get_user_role() = ANY (ARRAY[''Master''::text, ''Administrador''::text]))',
        cmd.relname
      );
      RAISE NOTICE 'RLS (event trigger) habilitado em %', cmd.relname;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    -- Nunca bloquear o DDL do chamador: o objetivo é proteção, não veto.
    RAISE WARNING 'enforce_rls_snapshot_backup falhou para tabela recém-criada: %', SQLERRM;
  END;
END;
$$;

DROP EVENT TRIGGER IF EXISTS trg_enforce_rls_snapshot_backup;
CREATE EVENT TRIGGER trg_enforce_rls_snapshot_backup
  ON ddl_command_end
  EXECUTE FUNCTION public.enforce_rls_snapshot_backup();
