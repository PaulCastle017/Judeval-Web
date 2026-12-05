-- =============================================================================
-- JUDEVAL · Alineación de voley por set (sets 1 a 3) y DNI opcional del jugador/a
-- (texto + imagen en un bucket privado de Storage, con autorización obligatoria).
-- La rotación de voley ya guardada pasa al Set 1; fútbol sala no cambia.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Alineaciones por set (solo voley)
-- -----------------------------------------------------------------------------
create table public.match_set_lineups (
  match_id   uuid not null,
  set_number smallint not null check (set_number between 1 and 3),
  slot       text not null check (slot in ('p1', 'p2', 'p3', 'p4', 'p5', 'p6')),
  player_id  uuid not null,
  updated_at timestamptz not null default now(),
  primary key (match_id, set_number, slot),
  -- Nadie ocupa dos puestos en el mismo set
  unique (match_id, set_number, player_id),
  -- Solo convocadas; al quitar a alguien de la convocatoria sale de las tres alineaciones
  foreign key (match_id, player_id) references public.match_players (match_id, player_id) on delete cascade
);

create or replace function public.match_set_lineups_volley_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.matches m join public.categories c on c.id = m.category_id
     where m.id = new.match_id and c.sport = 'voley'
  ) then
    raise exception 'Las alineaciones por set son solo de voley' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger match_set_lineups_volley_only
  before insert or update on public.match_set_lineups
  for each row execute function public.match_set_lineups_volley_only();
create trigger audit_match_set_lineups
  before insert or update on public.match_set_lineups
  for each row execute function public.audit_fields();

-- Alineación de un set en una sola transacción. p_slots: { "p1": "<player_id>", … }
create or replace function public.set_match_set_lineup(p_match_id uuid, p_set smallint, p_slots jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
begin
  if not exists (select 1 from public.matches where id = p_match_id) then
    raise exception 'Partido no encontrado' using errcode = 'P0002';
  end if;
  if p_set is null or p_set not between 1 and 3 then
    raise exception 'Set no válido (1 a 3)' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_slots, '{}'::jsonb)) <> 'object' then
    raise exception 'Alineación no válida' using errcode = '22023';
  end if;
  if (select count(*) <> count(distinct value) from jsonb_each_text(coalesce(p_slots, '{}'::jsonb))) then
    raise exception 'Una persona no puede ocupar dos puestos en el mismo set' using errcode = '23505';
  end if;

  delete from public.match_set_lineups where match_id = p_match_id and set_number = p_set;

  for r in select key, value from jsonb_each_text(coalesce(p_slots, '{}'::jsonb)) loop
    if not exists (select 1 from public.match_players where match_id = p_match_id and player_id = r.value::uuid) then
      raise exception 'Solo se puede alinear a personas convocadas' using errcode = '23503';
    end if;
    insert into public.match_set_lineups (match_id, set_number, slot, player_id) values (p_match_id, p_set, r.key, r.value::uuid);
  end loop;
end;
$$;

-- La rotación inicial ya guardada en voley pasa al Set 1 (fútbol sala no se toca)
insert into public.match_set_lineups (match_id, set_number, slot, player_id)
select mp.match_id, 1, mp.lineup_slot, mp.player_id
  from public.match_players mp
  join public.matches m on m.id = mp.match_id
  join public.categories c on c.id = m.category_id
 where c.sport = 'voley' and mp.lineup_slot in ('p1', 'p2', 'p3', 'p4', 'p5', 'p6');
update public.match_players set lineup_slot = null where lineup_slot in ('p1', 'p2', 'p3', 'p4', 'p5', 'p6');

revoke all on public.match_set_lineups from anon, authenticated;
grant select, insert, update, delete on public.match_set_lineups to authenticated;
alter table public.match_set_lineups enable row level security;

create policy "match_set_lineups: staff lee"
  on public.match_set_lineups for select to authenticated using ((select public.is_active_staff()));
create policy "match_set_lineups: staff crea"
  on public.match_set_lineups for insert to authenticated with check ((select public.is_active_staff()));
create policy "match_set_lineups: staff edita"
  on public.match_set_lineups for update to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
create policy "match_set_lineups: staff borra"
  on public.match_set_lineups for delete to authenticated using ((select public.is_active_staff()));

-- -----------------------------------------------------------------------------
-- DNI del jugador/a (dato sensible, en una tabla aparte de players para que no
-- viaje en cada listado). Solo se guarda con la autorización de la familia/tutor.
-- -----------------------------------------------------------------------------
create table public.player_documents (
  player_id      uuid primary key references public.players (id) on delete cascade,
  -- DNI (8 dígitos + letra) o NIE (X/Y/Z + 7 dígitos + letra); la letra de control la valida la app
  dni            text check (dni is null or dni ~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$'),
  -- Ruta en el bucket privado «dni»: <player_id>/<archivo>
  dni_image_path text check (dni_image_path is null or dni_image_path like player_id::text || '/%'),
  -- Autorización obligatoria: la app la envía al marcar la casilla; quién y cuándo los fija la BD
  consent        boolean not null check (consent),
  consent_by     uuid references public.profiles (id) on delete set null,
  consent_at     timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_by     uuid references public.profiles (id) on delete set null,
  updated_at     timestamptz not null default now(),
  -- Sin DNI ni imagen no hay nada que guardar (se borra la fila y con ella la autorización)
  check (dni is not null or dni_image_path is not null)
);

create or replace function public.player_documents_stamp_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- La autorización se registra al guardar un dato nuevo (alta, o DNI/imagen nuevos);
  -- quitar la imagen o el DNI no cambia quién autorizó ni cuándo.
  if tg_op = 'INSERT'
     or (new.dni is not null and new.dni is distinct from old.dni)
     or (new.dni_image_path is not null and new.dni_image_path is distinct from old.dni_image_path) then
    new.consent_by := coalesce((select auth.uid()), new.consent_by);
    new.consent_at := now();
  else
    new.consent_by := old.consent_by;
    new.consent_at := old.consent_at;
  end if;
  return new;
end;
$$;

create trigger player_documents_stamp_consent
  before insert or update on public.player_documents
  for each row execute function public.player_documents_stamp_consent();
create trigger audit_player_documents
  before insert or update on public.player_documents
  for each row execute function public.audit_fields();

revoke all on public.player_documents from anon, authenticated;
grant select, insert, update, delete on public.player_documents to authenticated;
alter table public.player_documents enable row level security;

create policy "player_documents: staff lee"
  on public.player_documents for select to authenticated using ((select public.is_active_staff()));
create policy "player_documents: staff crea"
  on public.player_documents for insert to authenticated with check ((select public.is_active_staff()));
create policy "player_documents: staff edita"
  on public.player_documents for update to authenticated
  using ((select public.is_active_staff())) with check ((select public.is_active_staff()));
create policy "player_documents: staff borra"
  on public.player_documents for delete to authenticated using ((select public.is_active_staff()));

-- Bucket PRIVADO para la imagen del DNI: 5 MB, imágenes o PDF. Nunca hay enlaces públicos:
-- la app pide enlaces firmados de 60 s. Solo el staff activo sube, ve, sustituye o borra,
-- y solo dentro de la carpeta de un jugador que existe.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dni', 'dni', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "dni: staff lee"
  on storage.objects for select to authenticated
  using (bucket_id = 'dni' and (select public.is_active_staff()));
create policy "dni: staff sube"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'dni' and (select public.is_active_staff())
    and exists (select 1 from public.players p where p.id::text = (storage.foldername(name))[1])
  );
create policy "dni: staff sustituye"
  on storage.objects for update to authenticated
  using (bucket_id = 'dni' and (select public.is_active_staff()))
  with check (bucket_id = 'dni' and (select public.is_active_staff()));
create policy "dni: staff borra"
  on storage.objects for delete to authenticated
  using (bucket_id = 'dni' and (select public.is_active_staff()));

-- Permisos de las funciones nuevas
revoke execute on function public.match_set_lineups_volley_only() from public, anon, authenticated;
revoke execute on function public.player_documents_stamp_consent() from public, anon, authenticated;
revoke execute on function public.set_match_set_lineup(uuid, smallint, jsonb) from public, anon;
grant  execute on function public.set_match_set_lineup(uuid, smallint, jsonb) to authenticated;
