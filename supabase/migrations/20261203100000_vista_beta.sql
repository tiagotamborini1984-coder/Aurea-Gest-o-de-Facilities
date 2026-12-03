-- ============================================================================
-- Aurea Vista (BETA INTERNA — não liberado a clientes)
-- Mapeamento Visual de Ambientes: foto de um ambiente como fundo + camada
-- editável de itens (mesa, extintor, máquina…) posicionados em PERCENTUAL da
-- imagem, para funcionar em qualquer tela/impressão.
--
-- FASE BETA: acesso só via rota direta /beta/vista, restrito a Master no
-- frontend. O banco permite Master/Admin por tenant (padrão do sistema), mas
-- NENHUM menu, ALL_MODULES/ALL_MENUS, accessible_menus ou routeMenuMap é
-- alterado — para liberar depois, veja VISTA_BETA_ENABLED em
-- src/pages/vista/vista-beta.ts e o guia de liberação comentado lá.
--
-- Totalmente aditiva: só CRIA tabelas/bucket/policies (regra permanente do
-- usuário: nada de DELETE/DROP em nada existente).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) vista_ambientes — o "mapa" de um ambiente (foto + metadados)
-- ---------------------------------------------------------------------------
create table if not exists public.vista_ambientes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  plant_id uuid references public.plants(id) on delete set null,
  nome text not null,
  foto_path text not null,
  criado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vista_ambientes_client on public.vista_ambientes (client_id);
create index if not exists idx_vista_ambientes_plant on public.vista_ambientes (plant_id);

-- ---------------------------------------------------------------------------
-- 2) vista_itens — itens posicionados sobre a foto (posição em % da imagem)
-- ---------------------------------------------------------------------------
create table if not exists public.vista_itens (
  id uuid primary key default gen_random_uuid(),
  ambiente_id uuid not null references public.vista_ambientes(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  tipo_item text not null,
  rotulo text not null default '',
  cor text not null default '#3b82f6',
  forma text not null default 'retangulo',
  -- posição/dimensão em PERCENTUAL da imagem (0–100)
  x numeric(6,3) not null default 50,
  y numeric(6,3) not null default 50,
  largura numeric(6,3) not null default 10,
  altura numeric(6,3) not null default 6,
  rotacao numeric(6,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vista_itens_ambiente on public.vista_itens (ambiente_id);
create index if not exists idx_vista_itens_client on public.vista_itens (client_id);

-- ---------------------------------------------------------------------------
-- 3) vista_itens_biblioteca — itens padrão reutilizáveis por cliente
-- ---------------------------------------------------------------------------
create table if not exists public.vista_itens_biblioteca (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  tipo_item text not null,
  rotulo text not null,
  cor text not null default '#3b82f6',
  forma text not null default 'retangulo',
  criado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (client_id, rotulo)
);

create index if not exists idx_vista_itens_biblioteca_client on public.vista_itens_biblioteca (client_id);

-- ---------------------------------------------------------------------------
-- 4) updated_at (padrão OCS)
-- ---------------------------------------------------------------------------
create or replace function public.set_vista_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_vista_ambientes_updated_at on public.vista_ambientes;
create trigger trg_vista_ambientes_updated_at
  before update on public.vista_ambientes
  for each row execute function public.set_vista_updated_at();

drop trigger if exists trg_vista_itens_updated_at on public.vista_itens;
create trigger trg_vista_itens_updated_at
  before update on public.vista_itens
  for each row execute function public.set_vista_updated_at();

-- Guard de deleção em massa (padrão das tabelas críticas — regra permanente)
drop trigger if exists trg_guard_mass_delete_vista_ambientes on public.vista_ambientes;
create trigger trg_guard_mass_delete_vista_ambientes
  before delete on public.vista_ambientes
  for each statement execute function public.guard_prevent_mass_delete();

drop trigger if exists trg_guard_mass_delete_vista_itens on public.vista_itens;
create trigger trg_guard_mass_delete_vista_itens
  before delete on public.vista_itens
  for each statement execute function public.guard_prevent_mass_delete();

-- ---------------------------------------------------------------------------
-- 5) RLS por tenant — mesmo padrão do resto do sistema
--    (get_user_client_id(); Master/Admin veem tudo)
-- ---------------------------------------------------------------------------
alter table public.vista_ambientes enable row level security;
alter table public.vista_itens enable row level security;
alter table public.vista_itens_biblioteca enable row level security;

create policy tenant_isolation_vista_ambientes_select
  on public.vista_ambientes for select
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_ambientes_insert
  on public.vista_ambientes for insert
  to authenticated
  with check (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_ambientes_update
  on public.vista_ambientes for update
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  )
  with check (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_ambientes_delete
  on public.vista_ambientes for delete
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

-- Itens: escopados por ambiente (cascade de tenant via vista_ambientes)
create policy tenant_isolation_vista_itens_select
  on public.vista_itens for select
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
    or exists (
      select 1 from public.vista_ambientes a
       where a.id = ambiente_id
         and (a.client_id = public.get_user_client_id()
              or public.get_user_role() in ('Master', 'Administrador'))
    )
  );

create policy tenant_isolation_vista_itens_insert
  on public.vista_itens for insert
  to authenticated
  with check (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_itens_update
  on public.vista_itens for update
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  )
  with check (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_itens_delete
  on public.vista_itens for delete
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_itens_biblioteca_select
  on public.vista_itens_biblioteca for select
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_itens_biblioteca_insert
  on public.vista_itens_biblioteca for insert
  to authenticated
  with check (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_itens_biblioteca_update
  on public.vista_itens_biblioteca for update
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  )
  with check (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

create policy tenant_isolation_vista_itens_biblioteca_delete
  on public.vista_itens_biblioteca for delete
  to authenticated
  using (
    client_id = public.get_user_client_id()
    or public.get_user_role() in ('Master', 'Administrador')
  );

-- ---------------------------------------------------------------------------
-- 6) Bucket PRIVADO vista-fotos — foto de fundo dos ambientes.
--    Caminho do objeto: "<client_id>/<ambiente_id>/<uuid>-<arquivo>".
--    Policies espelham o padrão HE/OCS: mesmo tenant, Master enxerga tudo.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vista-fotos',
  'vista-fotos',
  false, -- PRIVADO: renderização via Signed URL autenticada, como OCS/HE
  10485760, -- 10 MB
  ARRAY['image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

create policy "vista_fotos_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'vista-fotos'
    and exists (
      select 1 from public.vista_ambientes a
      where a.id::text = (storage.foldername(name))[2]
        and (a.client_id = public.get_user_client_id()
             or public.get_user_role() in ('Master', 'Administrador'))
    )
  );

create policy "vista_fotos_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'vista-fotos'
    and exists (
      select 1 from public.vista_ambientes a
      where a.id::text = (storage.foldername(name))[2]
        and (a.client_id = public.get_user_client_id()
             or public.get_user_role() in ('Master', 'Administrador'))
    )
  );

create policy "vista_fotos_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'vista-fotos'
    and exists (
      select 1 from public.vista_ambientes a
      where a.id::text = (storage.foldername(name))[2]
        and (a.client_id = public.get_user_client_id()
             or public.get_user_role() in ('Master', 'Administrador'))
    )
  );

create policy "vista_fotos_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'vista-fotos'
    and exists (
      select 1 from public.vista_ambientes a
      where a.id::text = (storage.foldername(name))[2]
        and (a.client_id = public.get_user_client_id()
             or public.get_user_role() in ('Master', 'Administrador'))
    )
  );
