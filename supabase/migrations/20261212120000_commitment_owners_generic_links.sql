-- =============================================================================
-- JUDEVAL · Responsables de los objetivos (uno o varios entrenadores, o «Todos») y
-- enlaces genéricos en la Biblioteca de ejercicios (cualquier https://).
-- Solo añade y relaja: no cambia datos existentes.
-- =============================================================================

-- Responsables de un objetivo (compromiso). Sin filas = «Todos» (todo el equipo técnico).
-- Los objetivos que ya existían quedan como «Todos»: nadie los tenía asignados.
create table public.commitment_owners (
  commitment_id uuid not null references public.team_commitments (id) on delete cascade,
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (commitment_id, profile_id)
);
create index commitment_owners_profile_idx on public.commitment_owners (profile_id);

revoke all on public.commitment_owners from anon, authenticated;
grant select, insert, delete on public.commitment_owners to authenticated;
alter table public.commitment_owners enable row level security;

-- Igual que los objetivos: todo el staff activo los ve y los cambia
create policy "commitment_owners: staff lee"
  on public.commitment_owners for select to authenticated using ((select public.is_active_staff()));
create policy "commitment_owners: staff asigna"
  on public.commitment_owners for insert to authenticated with check ((select public.is_active_staff()));
create policy "commitment_owners: staff quita"
  on public.commitment_owners for delete to authenticated using ((select public.is_active_staff()));

-- Sustituye los responsables de un objetivo en una sola transacción. Lista vacía = «Todos».
create or replace function public.set_commitment_owners(p_commitment_id uuid, p_owner_ids uuid[] default '{}')
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.team_commitments where id = p_commitment_id) then
    raise exception 'Objetivo no encontrado' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_owner_ids, '{}')) as o(id)
     where not exists (select 1 from public.profiles p where p.id = o.id and p.active)
  ) then
    raise exception 'Los responsables deben ser cuentas activas del equipo técnico' using errcode = '23503';
  end if;

  delete from public.commitment_owners where commitment_id = p_commitment_id;
  insert into public.commitment_owners (commitment_id, profile_id)
  select distinct p_commitment_id, o.id from unnest(coalesce(p_owner_ids, '{}')) as o(id);
end;
$$;

revoke execute on function public.set_commitment_owners(uuid, uuid[]) from public, anon;
grant  execute on function public.set_commitment_owners(uuid, uuid[]) to authenticated;

-- Biblioteca: cualquier enlace https:// (no solo YouTube o Instagram), hasta 500 caracteres.
-- Los enlaces que ya había (YouTube, Instagram) siguen siendo válidos.
alter table public.exercises drop constraint exercises_url_check;
alter table public.exercises
  add constraint exercises_url_check check (
    url is null or (url ~* '^https://[a-z0-9.-]+\.[a-z]{2,}(:[0-9]+)?(/[^[:space:]<>"]*)?$' and char_length(url) <= 500)
  );
