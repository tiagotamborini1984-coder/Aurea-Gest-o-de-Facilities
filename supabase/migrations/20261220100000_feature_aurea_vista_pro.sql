-- ============================================================================
-- Feature do catálogo: "Aurea Vista Pro" (editor de planta estilo arquitetura)
--
-- - Registra a feature aurea_vista_pro em system_features SEM vínculo a
--   nenhuma versão (quem vincula é o Tiago na tela /admin/versoes).
-- - Cria a função client_has_feature(feature_key, client_id): gate de feature
--   por cliente (clients.version_id → version_features → system_features).
-- - Cria a tabela vista_pro_plantas (plantas por cliente, layout em JSONB) e o
--   bucket privado vista-pro-fundos (imagem de fundo), ambos com RLS por tenant
--   e exigindo a feature. Nada existente é alterado.
-- ============================================================================

-- Backup interno antes de tocar no catálogo de produção
create table if not exists public.snapshot_system_features_vista_pro_20261220
  as select * from public.system_features;

-- 1) Catálogo: feature sem vínculo a versão (idempotente)
insert into public.system_features (feature_key, name, description)
select
  'aurea_vista_pro',
  'Aurea Vista Pro',
  'Editor de planta em estilo arquitetura: desenhe paredes, arraste móveis e monte o layout dos ambientes'
where not exists (
  select 1 from public.system_features where feature_key = 'aurea_vista_pro'
);

-- 2) Gate de feature por cliente
create or replace function public.client_has_feature(p_feature_key text, p_client_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.clients c
      join public.version_features vf on vf.version_id = c.version_id
      join public.system_features sf on sf.id = vf.feature_id
     where c.id = case
             when public.get_user_role() = 'Master'
               then coalesce(p_client_id, public.get_user_client_id())
             else public.get_user_client_id()
           end
       and sf.feature_key = p_feature_key
  );
$$;

revoke execute on function public.client_has_feature(text, uuid) from public, anon;
grant execute on function public.client_has_feature(text, uuid) to authenticated;

-- 3) Plantas do Aurea Vista Pro
create table if not exists public.vista_pro_plantas (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  nome text not null,
  -- caminho no bucket vista-pro-fundos (null = só desenho de paredes)
  fundo_path text,
  -- itens, paredes e viewport do layout (somente visual)
  layout jsonb not null default '{}'::jsonb,
  criado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vista_pro_plantas_client on public.vista_pro_plantas (client_id);

drop trigger if exists trg_vista_pro_plantas_updated_at on public.vista_pro_plantas;
create trigger trg_vista_pro_plantas_updated_at
  before update on public.vista_pro_plantas
  for each row execute function public.set_vista_updated_at();

drop trigger if exists trg_guard_mass_delete_vista_pro_plantas on public.vista_pro_plantas;
create trigger trg_guard_mass_delete_vista_pro_plantas
  before delete on public.vista_pro_plantas
  for each statement execute function public.guard_prevent_mass_delete();

alter table public.vista_pro_plantas enable row level security;

drop policy if exists vista_pro_plantas_select on public.vista_pro_plantas;
create policy vista_pro_plantas_select on public.vista_pro_plantas for select to authenticated
  using (
    public.get_user_role() = 'Master'
    or (client_id = public.get_user_client_id() and public.client_has_feature('aurea_vista_pro', client_id))
  );

drop policy if exists vista_pro_plantas_insert on public.vista_pro_plantas;
create policy vista_pro_plantas_insert on public.vista_pro_plantas for insert to authenticated
  with check (
    public.get_user_role() = 'Master'
    or (client_id = public.get_user_client_id() and public.client_has_feature('aurea_vista_pro', client_id))
  );

drop policy if exists vista_pro_plantas_update on public.vista_pro_plantas;
create policy vista_pro_plantas_update on public.vista_pro_plantas for update to authenticated
  using (
    public.get_user_role() = 'Master'
    or (client_id = public.get_user_client_id() and public.client_has_feature('aurea_vista_pro', client_id))
  )
  with check (
    public.get_user_role() = 'Master'
    or (client_id = public.get_user_client_id() and public.client_has_feature('aurea_vista_pro', client_id))
  );

drop policy if exists vista_pro_plantas_delete on public.vista_pro_plantas;
create policy vista_pro_plantas_delete on public.vista_pro_plantas for delete to authenticated
  using (
    public.get_user_role() = 'Master'
    or (client_id = public.get_user_client_id() and public.client_has_feature('aurea_vista_pro', client_id))
  );

-- 4) Bucket privado de imagens de fundo: caminho "<client_id>/<uuid>-<arquivo>"
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vista-pro-fundos',
  'vista-pro-fundos',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

drop policy if exists vista_pro_fundos_select on storage.objects;
create policy vista_pro_fundos_select on storage.objects for select to authenticated
  using (
    bucket_id = 'vista-pro-fundos'
    and (
      public.get_user_role() = 'Master'
      or ((storage.foldername(name))[1] = public.get_user_client_id()::text
          and public.client_has_feature('aurea_vista_pro'))
    )
  );

drop policy if exists vista_pro_fundos_insert on storage.objects;
create policy vista_pro_fundos_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'vista-pro-fundos'
    and (
      public.get_user_role() = 'Master'
      or ((storage.foldername(name))[1] = public.get_user_client_id()::text
          and public.client_has_feature('aurea_vista_pro'))
    )
  );

drop policy if exists vista_pro_fundos_update on storage.objects;
create policy vista_pro_fundos_update on storage.objects for update to authenticated
  using (
    bucket_id = 'vista-pro-fundos'
    and (
      public.get_user_role() = 'Master'
      or ((storage.foldername(name))[1] = public.get_user_client_id()::text
          and public.client_has_feature('aurea_vista_pro'))
    )
  );

drop policy if exists vista_pro_fundos_delete on storage.objects;
create policy vista_pro_fundos_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'vista-pro-fundos'
    and (
      public.get_user_role() = 'Master'
      or ((storage.foldername(name))[1] = public.get_user_client_id()::text
          and public.client_has_feature('aurea_vista_pro'))
    )
  );
