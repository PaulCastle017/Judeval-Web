-- =============================================================================
-- JUDEVAL · Responsable de los seguimientos, compromisos de «Toda la escuela»
-- y retirada de «Sin noticias individuales».
-- No borra datos: solo añade una columna, relaja un NOT NULL y quita una función de lectura.
-- =============================================================================

-- Responsable de un seguimiento ---------------------------------------------------------
-- Un entrenador concreto, o null = «Todos los entrenadores» (lo acompañan todos a la vez).
alter table public.player_notes
  add column follow_up_owner uuid references public.profiles (id) on delete set null;

-- Los seguimientos que ya existían pasan a tener como responsable a quien los apuntó
update public.player_notes set follow_up_owner = author_id where follow_up and author_id is not null;

create index player_notes_owner_pending_idx
  on public.player_notes (follow_up_owner) where follow_up and not follow_up_done;

-- Cambiar el responsable: lo puede hacer el autor, el responsable actual, cualquiera si el
-- responsable es «Todos» (todos lo son), o un admin. Solo afecta al responsable, no al texto.
create or replace function public.set_note_follow_up_owner(p_note_id uuid, p_owner uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note record;
  v_uid  uuid := (select auth.uid());
begin
  if not public.is_active_staff() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select author_id, follow_up_owner into v_note
    from public.player_notes
   where id = p_note_id and follow_up;
  if not found then
    raise exception 'Nota no encontrada o sin seguimiento' using errcode = 'P0002';
  end if;

  if not (public.is_admin() or v_note.author_id = v_uid or v_note.follow_up_owner = v_uid or v_note.follow_up_owner is null) then
    raise exception 'Solo el autor, el responsable o un admin pueden cambiar el responsable' using errcode = '42501';
  end if;

  if p_owner is not null and not exists (select 1 from public.profiles where id = p_owner and active) then
    raise exception 'El responsable debe ser una cuenta activa del equipo técnico' using errcode = '23503';
  end if;

  update public.player_notes set follow_up_owner = p_owner where id = p_note_id;
end;
$$;

revoke execute on function public.set_note_follow_up_owner(uuid, uuid) from public, anon;
grant  execute on function public.set_note_follow_up_owner(uuid, uuid) to authenticated;

-- Compromisos de «Toda la escuela» (fútbol sala y voley) -------------------------------------
-- sport null = los dos deportes. Una categoría siempre es de un deporte: la FK compuesta
-- (category_id, sport) no se comprueba si sport es null, de ahí el CHECK.
alter table public.team_commitments alter column sport drop not null;
alter table public.team_commitments
  add constraint team_commitments_school_without_category check (sport is not null or category_id is null);

-- «Sin noticias individuales» se retira de la app (las notas no se tocan) ----------------------
drop function public.player_last_news(public.sport_type);
