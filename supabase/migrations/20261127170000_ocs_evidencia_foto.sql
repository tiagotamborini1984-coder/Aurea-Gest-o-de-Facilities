-- OCS: evidência fotográfica (JPEG/PNG) + campos de não conformidade (responsável e SLA)
-- Requisitos do usuário em /gestao-seguranca/ocs:
--  1) upload de foto como evidência, mostrada ABERTA no relatório impresso;
--  2) ao marcar "Não Conforme", apontar responsável pela resolução e SLA (prazo),
--     salvos com a observação; depois, abrir tarefa de NC no Gestão de Tarefas.
--
-- Padrão do anexo de HE (20261123160000): bucket privado do Supabase + policies
-- por client_id do perfil do chamador.
-- O caminho do objeto é "<ocs_id>/evidencia.<ext>" — a pasta identifica a OCS.

-- ---------------------------------------------------------------------------
-- 1) Colunas aditivas em ocs_observacoes (nullable — histórico intacto)
-- ---------------------------------------------------------------------------
alter table public.ocs_observacoes
  add column if not exists evidencia_foto_path text;

-- NC apontada no checklist: { item, categoria, responsavel_id, prazo, observacao }
alter table public.ocs_observacoes
  add column if not exists nao_conformidade jsonb;

comment on column public.ocs_observacoes.evidencia_foto_path is 'Caminho do objeto no bucket privado ocs-evidencias (foto JPEG/PNG anexada como evidência da observação).';
comment on column public.ocs_observacoes.nao_conformidade is 'Não conformidade apontada no checklist: { item, categoria, responsavel_id, prazo, observacao } — alimenta a tarefa de NC no Gestão de Tarefas.';

-- ---------------------------------------------------------------------------
-- 2) Bucket privado ocs-evidencias
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('ocs-evidencias', 'ocs-evidencias', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 3) Policies do bucket — quem pode ver a OCS pode ver a evidência.
--    Escopo: perfil do chamador pertence ao client_id da OCS (pasta 1 do path)
--    ou é Master (sem client_id). Nenhuma role escapa do escopo de tenant.
-- ---------------------------------------------------------------------------
create policy "ocs evidencias select auth"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'ocs-evidencias'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (
          p.role = 'Master'
          or p.client_id = (select o.client_id from public.ocs_observacoes o where o.id::text = (storage.foldername(name))[1])
        )
    )
  );

create policy "ocs evidencias insert auth"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ocs-evidencias'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (
          p.role = 'Master'
          or p.client_id = (select o.client_id from public.ocs_observacoes o where o.id::text = (storage.foldername(name))[1])
        )
    )
  );

create policy "ocs evidencias update auth"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'ocs-evidencias'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (
          p.role = 'Master'
          or p.client_id = (select o.client_id from public.ocs_observacoes o where o.id::text = (storage.foldername(name))[1])
        )
    )
  );

create policy "ocs evidencias delete auth"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'ocs-evidencias'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (
          p.role = 'Master'
          or p.client_id = (select o.client_id from public.ocs_observacoes o where o.id::text = (storage.foldername(name))[1])
        )
    )
  );
