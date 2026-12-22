-- Self-test DESCARTÁVEL (não aplicável em produção): cria uma tabela de teste
-- backup_* para validar o event trigger trg_enforce_rls_snapshot_backup e em
-- seguida remove tudo, sem deixar rastro.
CREATE TABLE public.backup_selftest_rls_event_trigger_20261222 (id int);

DO $$
BEGIN
  IF NOT (SELECT c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'backup_selftest_rls_event_trigger_20261222') THEN
    RAISE EXCEPTION 'event trigger NAO habilitou RLS na tabela de teste';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'backup_selftest_rls_event_trigger_20261222' AND policyname = 'snapshot_read_auth') THEN
    RAISE EXCEPTION 'event trigger NAO criou a policy snapshot_read_auth na tabela de teste';
  END IF;
END $$;

DROP TABLE public.backup_selftest_rls_event_trigger_20261222;
