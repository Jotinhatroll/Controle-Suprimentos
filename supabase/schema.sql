-- Gestão Patrimonial | Departamento de Suprimentos
-- Execute no SQL Editor do seu projeto Supabase.
create extension if not exists pgcrypto;

create type public.app_role as enum ('admin','suprimentos','obra','consulta');
create type public.equipment_status as enum ('disponivel','em_obra','em_manutencao','baixado');
create type public.maintenance_status as enum ('solicitada','em_analise','aprovada','reprovada','em_execucao','concluida','cancelada');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.app_role not null default 'consulta',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  address text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  asset_tag text,
  name text not null,
  category text,
  brand text,
  model text,
  serial_number text,
  purchase_date date,
  purchase_value numeric(14,2) not null default 0 check (purchase_value >= 0),
  useful_life_months integer check (useful_life_months is null or useful_life_months > 0),
  purchase_location text,
  current_job_id uuid references public.jobs(id),
  status public.equipment_status not null default 'disponivel',
  condition text,
  photo_path text,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index equipment_asset_tag_idx on public.equipment(asset_tag);
create index equipment_current_job_idx on public.equipment(current_job_id);
create table public.equipment_movements (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id),
  from_job_id uuid references public.jobs(id),
  to_job_id uuid references public.jobs(id),
  movement_date timestamptz not null default now(),
  reason text,
  source text not null default 'manual' check (source in ('manual','almob_import','other_import')),
  external_reference text,
  recorded_by uuid references public.profiles(id),
  notes text
);
create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id),
  job_id uuid references public.jobs(id),
  requested_by uuid references public.profiles(id),
  description text not null,
  urgency text not null default 'normal' check (urgency in ('baixa','normal','alta','urgente')),
  status public.maintenance_status not null default 'solicitada',
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_note text,
  estimated_cost numeric(14,2),
  completed_at timestamptz
);
create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id),
  request_id uuid references public.maintenance_requests(id),
  service_date date not null default current_date,
  description text not null,
  supplier text,
  cost numeric(14,2) not null default 0 check (cost >= 0),
  invoice_reference text,
  document_path text,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  table_name text not null,
  record_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() and active = true $$;

create or replace function public.is_supply()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.current_role() in ('admin','suprimentos'), false) $$;

-- RLS: usuários autenticados leem cadastros; somente suprimentos/admin gerencia patrimônio.
alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.equipment enable row level security;
alter table public.equipment_movements enable row level security;
alter table public.maintenance_requests enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.audit_log enable row level security;

create policy "profiles read own or supply" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_supply());
create policy "supply manage profiles" on public.profiles for all to authenticated
using (public.is_supply()) with check (public.is_supply());

create policy "authenticated read jobs" on public.jobs for select to authenticated using (true);
create policy "supply manage jobs" on public.jobs for all to authenticated using (public.is_supply()) with check (public.is_supply());

create policy "authenticated read equipment" on public.equipment for select to authenticated using (true);
create policy "supply insert equipment" on public.equipment for insert to authenticated with check (public.is_supply());
create policy "supply update equipment" on public.equipment for update to authenticated using (public.is_supply()) with check (public.is_supply());
create policy "supply delete equipment" on public.equipment for delete to authenticated using (public.is_supply());

create policy "authenticated read movements" on public.equipment_movements for select to authenticated using (true);
create policy "supply create movements" on public.equipment_movements for insert to authenticated with check (public.is_supply());

-- Obras abrem solicitações; suprimentos/admin revisa. Obra não altera decisão.
create policy "read maintenance requests" on public.maintenance_requests for select to authenticated
using (public.is_supply() or requested_by = auth.uid());
create policy "job users create requests" on public.maintenance_requests for insert to authenticated
with check (requested_by = auth.uid() and public.current_role() in ('obra','suprimentos','admin'));
create policy "only supply review requests" on public.maintenance_requests for update to authenticated
using (public.is_supply()) with check (public.is_supply());

create policy "read maintenance records" on public.maintenance_records for select to authenticated using (public.is_supply());
create policy "supply manage maintenance records" on public.maintenance_records for all to authenticated
using (public.is_supply()) with check (public.is_supply());

create policy "supply read audit" on public.audit_log for select to authenticated using (public.is_supply());
create policy "authenticated write audit" on public.audit_log for insert to authenticated with check (actor_id = auth.uid());

-- Protege a aprovação mesmo contra chamadas diretas à API.
create or replace function public.guard_maintenance_review()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if (new.status is distinct from old.status or new.reviewed_by is distinct from old.reviewed_by
      or new.reviewed_at is distinct from old.reviewed_at or new.review_note is distinct from old.review_note)
     and not public.is_supply() then
    raise exception 'Somente o departamento de Suprimentos pode aprovar ou reprovar manutenções.';
  end if;
  if new.status in ('aprovada','reprovada') then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end; $$;
create trigger maintenance_review_guard before update on public.maintenance_requests
for each row execute function public.guard_maintenance_review();

-- Atualiza timestamp do equipamento.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
create trigger equipment_touch before update on public.equipment
for each row execute function public.touch_updated_at();

-- IMPORTANTE: criar usuários em Authentication e inserir perfil correspondente em profiles.
-- Primeiro usuário admin deve ser promovido manualmente pelo SQL Editor, após cadastro:
-- update public.profiles set role='admin' where id='UUID_DO_USUARIO';
