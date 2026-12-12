-- Tests de permisos (RLS). Ejecutar con: npx supabase test db
-- Todo ocurre dentro de una transacción que se deshace al final.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(196);

-- Usuarios de prueba ---------------------------------------------------------------
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local',    'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'coach1@test.local',   'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c2', 'coach2@test.local',   'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d1', 'inactive@test.local', 'authenticated', 'authenticated');

select is((select count(*)::int from profiles where id in (
  '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1',
  '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d1')),
  4, 'el trigger crea un perfil por usuario');
select is((select active from profiles where id = '00000000-0000-0000-0000-0000000000d1'),
  false, 'los perfiles nuevos nacen inactivos');

update profiles set active = true, role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update profiles set active = true where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');

-- Datos de prueba
insert into categories (id, name) values ('00000000-0000-0000-0000-00000000ca71', 'Test');
insert into players (id, category_id, first_name) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000ca71', 'Jugador Test');
insert into player_notes (id, player_id, author_id, body, follow_up) values
  ('00000000-0000-0000-0000-00000000b0c2', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000c2', 'Nota de coach2', true);

-- ANON ---------------------------------------------------------------------------
set local role anon;
select throws_ok('select * from public.players', '42501', null, 'anon no puede leer jugadores');
select throws_ok('select * from public.player_notes', '42501', null, 'anon no puede leer notas');
select throws_ok('select * from public.profiles', '42501', null, 'anon no puede leer perfiles');
select throws_ok($$insert into public.players (category_id, first_name) values ('00000000-0000-0000-0000-00000000ca71', 'X')$$,
  '42501', null, 'anon no puede crear jugadores');
select throws_ok('select * from public.player_attendance_stats()', '42501', null, 'anon no puede ejecutar estadísticas');
reset role;

-- USUARIO INACTIVO -----------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from players), 0, 'inactivo: no ve jugadores');
select is((select count(*)::int from player_notes), 0, 'inactivo: no ve notas');
select is((select count(*)::int from profiles), 1, 'inactivo: solo ve su propio perfil');
select throws_ok($$insert into public.players (category_id, first_name) values ('00000000-0000-0000-0000-00000000ca71', 'X')$$,
  '42501', null, 'inactivo: no puede crear jugadores');
select throws_ok($$select public.set_note_follow_up_done('00000000-0000-0000-0000-00000000b0c2')$$,
  '42501', null, 'inactivo: no puede resolver seguimientos');
reset role;

-- COACH 1 -------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from players where id = '00000000-0000-0000-0000-0000000000f1'), 1, 'coach: ve jugadores');
select is((select count(*)::int from player_notes where id = '00000000-0000-0000-0000-00000000b0c2'), 1, 'coach: ve notas de otros');
select lives_ok($$insert into public.players (id, category_id, first_name) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-00000000ca71', 'Nuevo')$$, 'coach: puede crear jugadores');
select lives_ok($$insert into public.player_notes (id, player_id, body) values
  ('00000000-0000-0000-0000-00000000b0c1', '00000000-0000-0000-0000-0000000000f1', 'Nota de coach1')$$, 'coach: puede crear notas');
select is((select author_id from player_notes where id = '00000000-0000-0000-0000-00000000b0c1'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'coach: la nota queda firmada por él');
-- Intento de suplantación: el trigger fuerza author_id = auth.uid()
insert into player_notes (id, player_id, author_id, body) values
  ('00000000-0000-0000-0000-00000000b0c3', '00000000-0000-0000-0000-0000000000f1',
   '00000000-0000-0000-0000-0000000000c2', 'suplantación');
select is((select author_id from player_notes where id = '00000000-0000-0000-0000-00000000b0c3'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'coach: no puede firmar notas como otro');
select throws_ok($$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1'$$,
  '42501', null, 'coach: no puede cambiarse el rol');
select throws_ok($$update public.profiles set active = true where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'coach: no puede activar cuentas');
select lives_ok($$update public.profiles set full_name = 'Coach Uno' where id = '00000000-0000-0000-0000-0000000000c1'$$,
  'coach: puede cambiar su nombre');
update player_notes set body = 'editada por coach1' where id = '00000000-0000-0000-0000-00000000b0c2';
delete from player_notes where id = '00000000-0000-0000-0000-00000000b0c2';
delete from players where id = '00000000-0000-0000-0000-0000000000f1';
select throws_ok($$insert into public.categories (name) values ('Hackers')$$, '42501', null, 'coach: no puede crear categorías');
select lives_ok($$select public.set_note_follow_up_done('00000000-0000-0000-0000-00000000b0c2')$$,
  'coach: puede resolver un seguimiento ajeno');
select lives_ok($$
  with s as (insert into public.training_sessions (category_id, session_date)
             values ('00000000-0000-0000-0000-00000000ca71', current_date) returning id)
  insert into public.attendance (session_id, player_id, status)
  select id, '00000000-0000-0000-0000-0000000000f1', 'presente' from s$$, 'coach: puede pasar lista');
select is((select presente from player_attendance_stats() where player_id = '00000000-0000-0000-0000-0000000000f1'),
  1, 'coach: estadísticas de asistencia');
reset role;

select is((select body from player_notes where id = '00000000-0000-0000-0000-00000000b0c2'),
  'Nota de coach2', 'coach no pudo editar la nota de otro');
select is((select count(*)::int from players where id = '00000000-0000-0000-0000-0000000000f1'),
  1, 'coach no pudo borrar jugadores');
select is((select role::text from profiles where id = '00000000-0000-0000-0000-0000000000c1'),
  'coach', 'el rol del coach no cambió');
select is((select follow_up_done from player_notes where id = '00000000-0000-0000-0000-00000000b0c2'),
  true, 'el seguimiento quedó resuelto');

-- ADMIN ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$insert into public.categories (name) values ('Infantiles')$$, 'admin: puede crear categorías');
delete from player_notes where id = '00000000-0000-0000-0000-00000000b0c2';
delete from players where id = '00000000-0000-0000-0000-0000000000f2';
reset role;

select is((select count(*)::int from player_notes where id = '00000000-0000-0000-0000-00000000b0c2'),
  0, 'admin pudo borrar la nota de otro');
select is((select count(*)::int from players where id = '00000000-0000-0000-0000-0000000000f2'),
  0, 'admin pudo borrar un jugador');

-- DEPORTES, REVISIONES LIBRES, NOTICIAS Y ENTRENAMIENTOS ---------------------------
insert into categories (id, name, sport) values ('00000000-0000-0000-0000-00000000ca72', 'Test', 'voley');
insert into players (id, category_id, first_name) values
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-00000000ca72', 'Jugadora Voley');

select throws_ok($$insert into public.team_commitments (sport, category_id, title)
  values ('voley', '00000000-0000-0000-0000-00000000ca71', 'Mal')$$,
  '23503', null, 'un compromiso no puede apuntar a una categoría de otro deporte');
select lives_ok($$insert into public.team_commitments (sport, category_id, title, status)
  values ('futsal', '00000000-0000-0000-0000-00000000ca71', 'Bien', 'cumplido')$$,
  'compromiso con categoría del mismo deporte y estado');
select throws_ok($$insert into public.categories (name, sport) values ('Test', 'voley')$$,
  '23505', null, 'el nombre de categoría es único dentro de cada deporte');

set local role anon;
select throws_ok('select * from public.review_players', '42501', null, 'anon no puede leer etiquetas de revisiones');
select throws_ok($$select public.save_review(null, 'futsal', current_date, 'x', '{}')$$, '42501', null, 'anon no puede guardar revisiones');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.save_review(null, 'futsal', current_date, 'x', '{}')$$, '42501', null, 'inactivo: no puede guardar revisiones');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.save_review(null, 'futsal', '2026-10-31', 'Revisión libre',
  array['00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1']::uuid[])$$,
  'coach: guarda revisión libre con jugador etiquetado (duplicados ignorados)');
select is((select count(*)::int from review_players rp join staff_reviews r on r.id = rp.review_id where r.body = 'Revisión libre'),
  1, 'coach: la etiqueta queda guardada una sola vez');
select lives_ok($$select public.save_review((select id from public.staff_reviews where body = 'Revisión libre'),
  'futsal', '2026-10-31', 'Revisión editada', '{}')$$, 'coach: edita la revisión y quita etiquetas');
select is((select count(*)::int from review_players rp join staff_reviews r on r.id = rp.review_id where r.body = 'Revisión editada'),
  0, 'coach: las etiquetas quitadas se borran');
select throws_ok($$select public.save_review(null, 'futsal', current_date, 'Atómica',
  array['00000000-0000-0000-0000-00000000dead']::uuid[])$$, '23503', null, 'save_review: un jugador inexistente aborta la operación');
select is((select count(*)::int from staff_reviews where body = 'Atómica'), 0, 'save_review es atómica: no queda revisión a medias');
select throws_ok($$insert into public.training_sessions (category_id, session_date, exercises)
  values ('00000000-0000-0000-0000-00000000ca71', '2030-01-01', '{"a": 1}')$$, '23514', null, 'exercises debe ser una lista');
select lives_ok($$insert into public.training_sessions (category_id, session_date, start_time, duration_minutes, exercises)
  values ('00000000-0000-0000-0000-00000000ca71', '2030-01-02', '17:00', 90, '[{"name": "Rondo", "minutes": 15, "notes": ""}]')$$,
  'coach: crea un entrenamiento planificado con ejercicios');
reset role;

-- PARTIDOS Y ENCUESTA DE WHATSAPP -------------------------------------------------
insert into matches (id, category_id, match_date, opponent) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000ca71', '2025-02-01', 'Rival');

set local role anon;
select throws_ok('select * from public.matches', '42501', null, 'anon no puede leer partidos');
select throws_ok('select * from public.poll_reminders', '42501', null, 'anon no puede leer encuestas');
select throws_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e1', '{}')$$, '42501', null, 'anon no puede convocar');
select throws_ok('select * from public.player_match_stats()', '42501', null, 'anon no puede ver estadísticas de partidos');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from matches), 0, 'inactivo: no ve partidos');
select throws_ok($$insert into public.poll_reminders (category_id, slot_date) values ('00000000-0000-0000-0000-00000000ca71', '2026-11-03')$$,
  '42501', null, 'inactivo: no puede marcar encuestas');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e1', array['00000000-0000-0000-0000-0000000000f1']::uuid[])$$,
  'coach: hace la convocatoria');
select is((select count(*)::int from match_players where match_id = '00000000-0000-0000-0000-0000000000e1'), 1, 'coach: queda una persona convocada');
select lives_ok($$update public.match_players set status = 'presente'
  where match_id = '00000000-0000-0000-0000-0000000000e1' and player_id = '00000000-0000-0000-0000-0000000000f1'$$, 'coach: pasa lista en el partido');
select lives_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e1', array['00000000-0000-0000-0000-0000000000f1']::uuid[])$$,
  'coach: vuelve a guardar la convocatoria');
select is((select status::text from match_players where match_id = '00000000-0000-0000-0000-0000000000e1'), 'presente',
  'set_match_squad conserva la asistencia de quien sigue convocado');
select is((select presente from public.player_match_stats('00000000-0000-0000-0000-00000000ca71') where player_id = '00000000-0000-0000-0000-0000000000f1'),
  1, 'estadísticas de partidos');
select throws_ok($$update public.matches set goals_for = 3 where id = '00000000-0000-0000-0000-0000000000e1'$$,
  '23514', null, 'el resultado no puede quedar a medias');
select lives_ok($$update public.matches set goals_for = 3, goals_against = 1 where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'coach: guarda el resultado');
select throws_ok($$select public.set_match_squad('00000000-0000-0000-0000-00000000dead', '{}')$$, 'P0002', null, 'convocatoria de un partido inexistente');
select lives_ok($$insert into public.poll_reminders (category_id, slot_date) values ('00000000-0000-0000-0000-00000000ca71', '2026-11-03')$$,
  'coach: marca la encuesta del martes como enviada');
select throws_ok($$insert into public.poll_reminders (category_id, slot_date) values ('00000000-0000-0000-0000-00000000ca71', '2026-11-03')$$,
  '23505', null, 'la misma encuesta no se marca dos veces');
select throws_ok($$insert into public.poll_reminders (category_id, slot_date) values ('00000000-0000-0000-0000-00000000ca71', '2026-11-04')$$,
  '23514', null, 'solo hay turnos de encuesta en martes y domingo');
select is((select created_by from poll_reminders where slot_date = '2026-11-03'), '00000000-0000-0000-0000-0000000000c1'::uuid,
  'la encuesta queda firmada por quien la marcó');
select lives_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e1', '{}')$$, 'coach: vacía la convocatoria');
select is((select count(*)::int from match_players where match_id = '00000000-0000-0000-0000-0000000000e1'), 0, 'la convocatoria queda vacía');
reset role;

-- RESULTADO POR SETS, ALINEACIÓN Y BIBLIOTECA ------------------------------------
insert into matches (id, category_id, match_date, opponent) values
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-00000000ca72', '2030-02-02', 'Rival Voley');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$update public.matches set sets = '[{"for":25,"against":20},{"for":20,"against":25},{"for":25,"against":22},{"for":25,"against":19}]' where id = '00000000-0000-0000-0000-0000000000e2'$$, 'voley: guarda un 3-1 por sets');
select is((select goals_for || '-' || goals_against from matches where id = '00000000-0000-0000-0000-0000000000e2'), '3-1', 'voley: los sets ganados se calculan solos');
select throws_ok($$update public.matches set sets = '[{"for":25,"against":20},{"for":25,"against":20}]' where id = '00000000-0000-0000-0000-0000000000e2'$$,
  '23514', null, 'voley: menos de 3 sets no vale');
select throws_ok($$update public.matches set sets = '[{"for":25,"against":25},{"for":25,"against":20},{"for":25,"against":20}]' where id = '00000000-0000-0000-0000-0000000000e2'$$,
  '23514', null, 'voley: un set no puede acabar empatado');
select throws_ok($$update public.matches set sets = '[{"for":25,"against":20},{"for":25,"against":20},{"for":25,"against":20},{"for":25,"against":20}]' where id = '00000000-0000-0000-0000-0000000000e2'$$,
  '23514', null, 'voley: no hay sets después de un 3-0');
select lives_ok($$update public.matches set sets = '[{"for":25,"against":20},{"for":20,"against":25},{"for":25,"against":22},{"for":19,"against":25},{"for":15,"against":12}]' where id = '00000000-0000-0000-0000-0000000000e2'$$,
  'voley: guarda un 3-2 a cinco sets');
select throws_ok($$insert into public.matches (category_id, match_date, opponent, goals_for, goals_against)
  values ('00000000-0000-0000-0000-00000000ca72', '2030-02-03', 'X', 2, 0)$$, '23514', null, 'voley: no se acepta marcador sin sets');
select throws_ok($$update public.matches set sets = '[{"for":25,"against":20},{"for":20,"against":25},{"for":25,"against":22},{"for":25,"against":19}]' where id = '00000000-0000-0000-0000-0000000000e1'$$, '23514', null, 'fútbol sala: no se aceptan sets');

select lives_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e1', array['00000000-0000-0000-0000-0000000000f1']::uuid[])$$, 'convoca para la alineación');
select lives_ok($$select public.set_match_lineup('00000000-0000-0000-0000-0000000000e1', '{"pivot":"00000000-0000-0000-0000-0000000000f1"}')$$, 'coach: guarda la alineación');
select is((select lineup_slot from match_players where match_id = '00000000-0000-0000-0000-0000000000e1' and player_id = '00000000-0000-0000-0000-0000000000f1'), 'pivot', 'el puesto queda guardado');
select throws_ok($$select public.set_match_lineup('00000000-0000-0000-0000-0000000000e1', '{"p1":"00000000-0000-0000-0000-0000000000f1"}')$$, '23514', null, 'no se usan puestos de voley en fútbol sala');
select throws_ok($$select public.set_match_lineup('00000000-0000-0000-0000-0000000000e1', '{"pivot":"00000000-0000-0000-0000-0000000000f1","cierre":"00000000-0000-0000-0000-0000000000f1"}')$$, '23505', null, 'una persona no ocupa dos puestos');
select throws_ok($$select public.set_match_lineup('00000000-0000-0000-0000-0000000000e1', '{"pivot":"00000000-0000-0000-0000-0000000000f3"}')$$, '23503', null, 'solo se alinea a personas convocadas');
select is((select lineup_slot from match_players where match_id = '00000000-0000-0000-0000-0000000000e1' and player_id = '00000000-0000-0000-0000-0000000000f1'), 'pivot',
  'set_match_lineup es atómica: un error no borra la alineación anterior');
select lives_ok($$select public.set_match_lineup('00000000-0000-0000-0000-0000000000e1', '{}')$$, 'coach: vacía la alineación');
select is((select lineup_slot from match_players where match_id = '00000000-0000-0000-0000-0000000000e1' and player_id = '00000000-0000-0000-0000-0000000000f1'), null, 'la alineación queda vacía');
reset role;

set local role anon;
select throws_ok('select * from public.exercises', '42501', null, 'anon no puede leer la biblioteca');
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from exercises), 0, 'inactivo: no ve la biblioteca');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$insert into public.exercises (id, sport, title, url, tags)
  values ('00000000-0000-0000-0000-0000000000b1', 'futsal', 'Rondo 4x2', 'https://youtu.be/dQw4w9WgXcQ', '{tecnica}')$$, 'coach: guarda un ejercicio con vídeo');
select throws_ok($$insert into public.exercises (sport, title) values ('futsal', 'Vacío')$$, '23514', null, 'un ejercicio necesita enlace o explicación');
select throws_ok($$insert into public.exercises (sport, title, url) values ('futsal', 'X', 'ftp://vimeo.com/1')$$, '23514', null, 'solo enlaces https://');
select throws_ok($$insert into public.exercises (sport, title, description, tags) values ('futsal', 'X', 'y', '{inventada}')$$, '23514', null, 'solo etiquetas conocidas');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
update exercises set title = 'Pirateado' where id = '00000000-0000-0000-0000-0000000000b1';
delete from exercises where id = '00000000-0000-0000-0000-0000000000b1';
reset role;
select is((select title from exercises where id = '00000000-0000-0000-0000-0000000000b1'), 'Rondo 4x2', 'otro coach no puede editar un ejercicio ajeno');
select is((select count(*)::int from exercises where id = '00000000-0000-0000-0000-0000000000b1'), 1, 'otro coach no puede borrar un ejercicio ajeno');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$delete from public.exercises where id = '00000000-0000-0000-0000-0000000000b1'$$, 'admin: puede borrar un ejercicio ajeno');
reset role;
select is((select count(*)::int from exercises where id = '00000000-0000-0000-0000-0000000000b1'), 0, 'el ejercicio queda borrado');

-- FINALIZAR Y REVISIÓN VINCULADA -------------------------------------------------------
insert into training_sessions (id, category_id, session_date) values ('00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-00000000ca71', '2025-03-01');

set local role anon;
select throws_ok($$update public.training_sessions set finished_at = now() where id = '00000000-0000-0000-0000-0000000000a7'$$, '42501', null, 'anon no puede finalizar entrenamientos');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$update public.training_sessions set finished_at = now(), finished_by = '00000000-0000-0000-0000-0000000000c1' where id = '00000000-0000-0000-0000-0000000000a7'$$, 'coach: finaliza un entrenamiento');
select isnt((select finished_at from training_sessions where id = '00000000-0000-0000-0000-0000000000a7'), null, 'el entrenamiento queda finalizado');
select lives_ok($$update public.training_sessions set finished_at = null, finished_by = null where id = '00000000-0000-0000-0000-0000000000a7'$$, 'coach: lo reabre');
select lives_ok($$update public.matches set finished_at = now() where id = '00000000-0000-0000-0000-0000000000e1'$$, 'coach: finaliza un partido');
select lives_ok($$select public.save_review(null, 'futsal', '2030-03-01', 'Revisión del entreno', '{}', '00000000-0000-0000-0000-0000000000a7', null)$$, 'coach: revisión vinculada al entrenamiento');
select is((select training_session_id from staff_reviews where body = 'Revisión del entreno'), '00000000-0000-0000-0000-0000000000a7'::uuid, 'la revisión queda vinculada');
select throws_ok($$select public.save_review(null, 'futsal', '2030-03-01', 'Otra', '{}', '00000000-0000-0000-0000-0000000000a7', null)$$, '23505', null, 'una sola revisión por entrenamiento');
select throws_ok($$select public.save_review(null, 'voley', '2030-03-01', 'Mal deporte', '{}', '00000000-0000-0000-0000-0000000000a7', null)$$, '23514', null, 'la revisión debe ser del deporte del evento');
select throws_ok($$insert into public.staff_reviews (sport, body, training_session_id, match_id) values ('futsal', 'x', '00000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000e1')$$,
  '23514', null, 'una revisión no se vincula a dos eventos');
select lives_ok($$select public.save_review(null, 'futsal', '2030-03-01', 'Revisión del partido', '{}', null, '00000000-0000-0000-0000-0000000000e1')$$, 'coach: revisión vinculada al partido');
select lives_ok($$select public.save_review((select id from public.staff_reviews where body = 'Revisión del entreno'), 'futsal', '2030-03-02', 'Editada', '{}')$$,
  'coach: edita la revisión desde el listado');
select is((select training_session_id from staff_reviews where body = 'Editada'), '00000000-0000-0000-0000-0000000000a7'::uuid, 'editar conserva el vínculo con el evento');
reset role;

delete from training_sessions where id = '00000000-0000-0000-0000-0000000000a7';
select is((select training_session_id from staff_reviews where body = 'Editada'), null, 'al borrar el evento la revisión se conserva sin vínculo');

-- INTEGRIDAD DE ENTRENAMIENTOS Y PARTIDOS (v7) -------------------------------------------
insert into categories (id, name) values ('00000000-0000-0000-0000-00000000ca73', 'Test B');
insert into players (id, category_id, first_name) values
  ('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-00000000ca73', 'De otra categoría');
insert into matches (id, category_id, match_date, opponent) values
  ('00000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-00000000ca71', '2025-05-01', 'Rival Día'),
  ('00000000-0000-0000-0000-0000000000e5', '00000000-0000-0000-0000-00000000ca71', '2030-05-01', 'Rival Futuro');
insert into training_sessions (id, category_id, session_date) values
  ('00000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-00000000ca71', '2025-04-01'),
  ('00000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-00000000ca71', '2025-04-02'),
  ('00000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-00000000ca71', '2030-04-03');
insert into attendance (session_id, player_id, status) values
  ('00000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000f1', 'presente');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
-- C1: convocados solo de la categoría del partido, y sin cambiar de categoría con convocatoria
select throws_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e4', array['00000000-0000-0000-0000-0000000000f9']::uuid[])$$,
  '23514', null, 'no se convoca a jugadores de otra categoría');
select lives_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e4', array['00000000-0000-0000-0000-0000000000f1']::uuid[])$$,
  'se convoca a jugadores de la categoría');
select throws_ok($$update public.matches set category_id = '00000000-0000-0000-0000-00000000ca73' where id = '00000000-0000-0000-0000-0000000000e4'$$,
  '23514', null, 'con convocatoria no se cambia la categoría del partido');
select lives_ok($$update public.matches set category_id = '00000000-0000-0000-0000-00000000ca73' where id = '00000000-0000-0000-0000-0000000000e5'$$,
  'sin convocatoria sí se cambia la categoría del partido');
-- C2: entrenamiento con lista no cambia de categoría
select throws_ok($$update public.training_sessions set category_id = '00000000-0000-0000-0000-00000000ca73' where id = '00000000-0000-0000-0000-0000000000a8'$$,
  '23514', null, 'con lista no se cambia la categoría del entrenamiento');
select lives_ok($$update public.training_sessions set category_id = '00000000-0000-0000-0000-00000000ca73' where id = '00000000-0000-0000-0000-0000000000a9'$$,
  'sin lista sí se cambia la categoría del entrenamiento');
-- C3: no se finaliza antes del día del evento
select throws_ok($$update public.training_sessions set finished_at = now() where id = '00000000-0000-0000-0000-0000000000aa'$$,
  '23514', null, 'no se finaliza un entrenamiento futuro');
select throws_ok($$update public.matches set finished_at = now() where id = '00000000-0000-0000-0000-0000000000e5'$$,
  '23514', null, 'no se finaliza un partido futuro');
-- M5: día de partido en una sola transacción
select lives_ok($$select public.save_match_day('00000000-0000-0000-0000-0000000000e4', '{"00000000-0000-0000-0000-0000000000f1": "presente"}', 2::smallint, 0::smallint, null)$$,
  'save_match_day guarda asistencia y resultado');
select is((select status::text from match_players where match_id = '00000000-0000-0000-0000-0000000000e4'), 'presente', 'la asistencia queda guardada');
select is((select goals_for::int from matches where id = '00000000-0000-0000-0000-0000000000e4'), 2, 'el resultado queda guardado');
select throws_ok($$select public.save_match_day('00000000-0000-0000-0000-0000000000e4', '{"00000000-0000-0000-0000-0000000000f1": null, "00000000-0000-0000-0000-0000000000f9": "presente"}', 5::smallint, 5::smallint, null)$$,
  '23503', null, 'save_match_day rechaza a quien no está convocado');
select is((select goals_for::int from matches where id = '00000000-0000-0000-0000-0000000000e4'), 2, 'si algo falla no se guarda nada (resultado intacto)');
select is((select status::text from match_players where match_id = '00000000-0000-0000-0000-0000000000e4'), 'presente', 'si algo falla no se guarda nada (asistencia intacta)');
reset role;

-- CALENDARIO Y ACTAS ---------------------------------------------------------------------
set local role anon;
select throws_ok($$select count(*) from public.calendar_events$$, '42501', null, 'anon no ve el calendario');
select throws_ok($$select count(*) from public.meetings$$, '42501', null, 'anon no ve las actas');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$insert into public.calendar_events (id, title, kind, event_date, start_time, end_time)
  values ('00000000-0000-0000-0000-00000000ee01', 'Reunión de la Estructura', 'reunion', '2030-06-01', '19:00', '20:30')$$, 'coach: crea un evento');
select is((select created_by from calendar_events where id = '00000000-0000-0000-0000-00000000ee01'), '00000000-0000-0000-0000-0000000000c1'::uuid, 'el autor queda registrado');
select throws_ok($$insert into public.calendar_events (title, event_date, start_time, end_time) values ('Mal', '2030-06-02', '20:00', '19:00')$$,
  '23514', null, 'la hora de fin debe ser posterior a la de inicio');
select lives_ok($$insert into public.meetings (id, title, meeting_date, event_id, sections)
  values ('00000000-0000-0000-0000-00000000aa01', 'Acta de junio', '2030-06-01', '00000000-0000-0000-0000-00000000ee01', '[{"title": "Temporada", "body": "…"}]')$$, 'coach: redacta un acta vinculada');
select throws_ok($$insert into public.meetings (title, meeting_date, sections) values ('Mal', '2030-06-01', '{"a": 1}')$$, '23514', null, 'el índice debe ser una lista');
select lives_ok($$insert into public.meetings (id, title, meeting_date) values ('00000000-0000-0000-0000-00000000aa02', 'Acta suelta', '2030-06-05')$$, 'coach: redacta un acta sin evento');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.calendar_events where id = '00000000-0000-0000-0000-00000000ee01'), 1, 'otro coach ve el evento');
select lives_ok($$update public.calendar_events set title = 'Reunión (editada)' where id = '00000000-0000-0000-0000-00000000ee01'$$, 'otro coach edita el evento');
select lives_ok($$update public.meetings set summary = 'Resumen añadido' where id = '00000000-0000-0000-0000-00000000aa01'$$, 'otro coach edita el acta');
select is((select updated_by from public.meetings where id = '00000000-0000-0000-0000-00000000aa01'), '00000000-0000-0000-0000-0000000000c2'::uuid, 'queda quién editó el acta por última vez');
select lives_ok($$delete from public.calendar_events where id = '00000000-0000-0000-0000-00000000ee01'$$, 'otro coach intenta borrar el evento');
select lives_ok($$delete from public.meetings where id = '00000000-0000-0000-0000-00000000aa02'$$, 'otro coach intenta borrar el acta');
reset role;
select is((select title from calendar_events where id = '00000000-0000-0000-0000-00000000ee01'), 'Reunión (editada)', 'otro coach no puede borrar un evento ajeno');
select is((select count(*)::int from meetings where id = '00000000-0000-0000-0000-00000000aa02'), 1, 'otro coach no puede borrar un acta ajena');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.calendar_events), 0, 'una cuenta desactivada no ve el calendario');
select is((select count(*)::int from public.meetings), 0, 'una cuenta desactivada no ve las actas');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$delete from public.meetings where id = '00000000-0000-0000-0000-00000000aa02'$$, 'el autor borra su acta');
reset role;
select is((select count(*)::int from meetings where id = '00000000-0000-0000-0000-00000000aa02'), 0, 'el acta queda borrada');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$delete from public.calendar_events where id = '00000000-0000-0000-0000-00000000ee01'$$, 'admin: borra un evento ajeno');
reset role;
select is((select count(*)::int from calendar_events where id = '00000000-0000-0000-0000-00000000ee01'), 0, 'el evento queda borrado');
select is((select event_id from meetings where id = '00000000-0000-0000-0000-00000000aa01'), null, 'al borrar el evento, el acta se conserva sin vínculo');

-- RESPONSABLE DE LOS SEGUIMIENTOS Y COMPROMISOS DE «TODA LA ESCUELA» (v8) -------------------
-- Sin claims: el trigger de auditoría no sustituye el autor de los datos de prueba
select set_config('request.jwt.claims', '{}', true);
insert into player_notes (id, player_id, author_id, body, follow_up, follow_up_owner) values
  ('00000000-0000-0000-0000-00000000b0f1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', 'Seguimiento de coach1', true, '00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-00000000b0f2', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', 'Seguimiento de todos', true, null),
  ('00000000-0000-0000-0000-00000000b0f3', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', 'Nota sin seguimiento', false, null);

set local role anon;
select throws_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f1', null)$$, '42501', null, 'anon no puede cambiar responsables');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f1', '00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'ni autor ni responsable: no puede cambiar el responsable');
select lives_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f2', '00000000-0000-0000-0000-0000000000c2')$$,
  'con responsable «Todos», cualquiera puede asumirlo');
select is((select follow_up_owner from player_notes where id = '00000000-0000-0000-0000-00000000b0f2'), '00000000-0000-0000-0000-0000000000c2'::uuid, 'queda el nuevo responsable');
select lives_ok($$insert into public.player_notes (player_id, body, follow_up, follow_up_owner)
  values ('00000000-0000-0000-0000-0000000000f1', 'Asignado a coach1', true, '00000000-0000-0000-0000-0000000000c1')$$, 'al crear se puede asignar a otra persona');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f1', '00000000-0000-0000-0000-0000000000c2')$$,
  'el autor cambia el responsable');
select throws_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f1', '00000000-0000-0000-0000-0000000000d1')$$,
  '23503', null, 'el responsable debe ser una cuenta activa');
select throws_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f3', null)$$,
  'P0002', null, 'solo las notas con seguimiento tienen responsable');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f1', null)$$,
  'el responsable actual lo pasa a «Todos»');
select is((select follow_up_owner from player_notes where id = '00000000-0000-0000-0000-00000000b0f1'), null, 'el seguimiento queda para todos');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.set_note_follow_up_owner('00000000-0000-0000-0000-00000000b0f2', '00000000-0000-0000-0000-0000000000c1')$$,
  'admin: cambia el responsable de cualquier seguimiento');
-- Compromisos de toda la escuela (los dos deportes)
select lives_ok($$insert into public.team_commitments (sport, title) values (null, 'Compromiso de la escuela')$$, 'compromiso de toda la escuela');
select throws_ok($$insert into public.team_commitments (sport, category_id, title) values (null, '00000000-0000-0000-0000-00000000ca71', 'Mal')$$,
  '23514', null, 'un compromiso de toda la escuela no lleva categoría');
reset role;

select hasnt_function('public', 'player_last_news', '«Sin noticias individuales» retirada');

-- ALINEACIÓN DE VOLEY POR SET Y DNI (v9) ------------------------------------------------
select set_config('request.jwt.claims', '{}', true);
insert into players (id, category_id, first_name) values
  ('00000000-0000-0000-0000-0000000000f8', '00000000-0000-0000-0000-00000000ca72', 'Segunda Voley');
insert into matches (id, category_id, match_date, opponent) values
  ('00000000-0000-0000-0000-0000000000e6', '00000000-0000-0000-0000-00000000ca72', '2030-07-01', 'Rival por sets');
insert into match_players (match_id, player_id) values
  ('00000000-0000-0000-0000-0000000000e6', '00000000-0000-0000-0000-0000000000f3'),
  ('00000000-0000-0000-0000-0000000000e6', '00000000-0000-0000-0000-0000000000f8');

set local role anon;
select throws_ok('select * from public.match_set_lineups', '42501', null, 'anon no ve las alineaciones por set');
select throws_ok('select * from public.player_documents', '42501', null, 'anon no ve los DNI');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.set_match_set_lineup('00000000-0000-0000-0000-0000000000e6', 1::smallint,
  '{"p1": "00000000-0000-0000-0000-0000000000f3", "p2": "00000000-0000-0000-0000-0000000000f8"}')$$, 'voley: guarda la alineación del set 1');
select lives_ok($$select public.set_match_set_lineup('00000000-0000-0000-0000-0000000000e6', 2::smallint,
  '{"p1": "00000000-0000-0000-0000-0000000000f8"}')$$, 'voley: guarda la alineación del set 2');
select is((select count(*)::int from match_set_lineups where match_id = '00000000-0000-0000-0000-0000000000e6' and set_number = 1), 2, 'el set 1 conserva sus 2 puestos');
select is((select count(*)::int from match_set_lineups where match_id = '00000000-0000-0000-0000-0000000000e6'), 3, 'cada set es independiente');
select throws_ok($$select public.set_match_set_lineup('00000000-0000-0000-0000-0000000000e6', 1::smallint,
  '{"p1": "00000000-0000-0000-0000-0000000000f3", "p2": "00000000-0000-0000-0000-0000000000f3"}')$$, '23505', null, 'nadie ocupa dos puestos en el mismo set');
select throws_ok($$select public.set_match_set_lineup('00000000-0000-0000-0000-0000000000e6', 3::smallint,
  '{"p1": "00000000-0000-0000-0000-0000000000f1"}')$$, '23503', null, 'solo se alinea a convocadas');
select throws_ok($$select public.set_match_set_lineup('00000000-0000-0000-0000-0000000000e6', 4::smallint, '{}')$$, '22023', null, 'solo hay sets 1 a 3');
select throws_ok($$select public.set_match_set_lineup('00000000-0000-0000-0000-0000000000e6', 3::smallint,
  '{"pivot": "00000000-0000-0000-0000-0000000000f3"}')$$, '23514', null, 'en voley los puestos son P1 a P6');
select is((select count(*)::int from match_set_lineups where match_id = '00000000-0000-0000-0000-0000000000e6' and set_number = 1), 2,
  'si algo falla, el set queda como estaba (atómico)');
select throws_ok($$select public.set_match_set_lineup('00000000-0000-0000-0000-0000000000e4', 1::smallint,
  '{"p1": "00000000-0000-0000-0000-0000000000f1"}')$$, '23514', null, 'fútbol sala no tiene alineaciones por set');
select lives_ok($$select public.set_match_squad('00000000-0000-0000-0000-0000000000e6', array['00000000-0000-0000-0000-0000000000f8']::uuid[])$$,
  'se quita a una persona de la convocatoria');
select is((select count(*)::int from match_set_lineups where player_id = '00000000-0000-0000-0000-0000000000f3'), 0,
  'y desaparece de las alineaciones de todos los sets');

-- DNI: autorización obligatoria, formato y al menos un dato
select lives_ok($$insert into public.player_documents (player_id, dni, consent) values ('00000000-0000-0000-0000-0000000000f1', '12345678Z', true)$$,
  'coach: guarda un DNI con autorización');
select is((select consent_by from player_documents where player_id = '00000000-0000-0000-0000-0000000000f1'), '00000000-0000-0000-0000-0000000000c1'::uuid,
  'queda quién registró la autorización');
select throws_ok($$insert into public.player_documents (player_id, dni, consent) values ('00000000-0000-0000-0000-0000000000f3', '12345678Z', false)$$,
  '23514', null, 'sin autorización no se guarda');
select throws_ok($$insert into public.player_documents (player_id, dni, consent) values ('00000000-0000-0000-0000-0000000000f3', 'ABC', true)$$,
  '23514', null, 'formato de DNI/NIE no válido');
select throws_ok($$insert into public.player_documents (player_id, consent) values ('00000000-0000-0000-0000-0000000000f3', true)$$,
  '23514', null, 'sin DNI ni imagen no hay nada que guardar');
select throws_ok($$insert into public.player_documents (player_id, dni_image_path, consent) values ('00000000-0000-0000-0000-0000000000f3', 'otra-carpeta/x.png', true)$$,
  '23514', null, 'la imagen tiene que estar en la carpeta del jugador/a');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.player_documents), 0, 'una cuenta desactivada no ve los DNI');
reset role;

select is((select public from storage.buckets where id = 'dni'), false, 'el bucket del DNI es privado');
select is((select file_size_limit::int from storage.buckets where id = 'dni'), 5242880, 'el bucket del DNI admite como mucho 5 MB');

-- RESPONSABLES DE LOS OBJETIVOS Y ENLACES GENÉRICOS (v10) ---------------------------------
select set_config('request.jwt.claims', '{}', true);
insert into team_commitments (id, sport, title) values ('00000000-0000-0000-0000-0000000000c9', 'futsal', 'Objetivo con responsables');

set local role anon;
select throws_ok('select * from public.commitment_owners', '42501', null, 'anon no ve los responsables de los objetivos');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.set_commitment_owners('00000000-0000-0000-0000-0000000000c9',
  array['00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2']::uuid[])$$, 'un objetivo con dos responsables');
select is((select count(*)::int from commitment_owners where commitment_id = '00000000-0000-0000-0000-0000000000c9'), 2, 'quedan los dos responsables');
select lives_ok($$select public.set_commitment_owners('00000000-0000-0000-0000-0000000000c9', '{}')$$, 'lista vacía = «Todos»');
select is((select count(*)::int from commitment_owners where commitment_id = '00000000-0000-0000-0000-0000000000c9'), 0, 'sin responsables nominales');
select throws_ok($$select public.set_commitment_owners('00000000-0000-0000-0000-0000000000c9',
  array['00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1']::uuid[])$$, '23503', null, 'solo cuentas activas');
select is((select count(*)::int from commitment_owners where commitment_id = '00000000-0000-0000-0000-0000000000c9'), 0, 'si algo falla no cambia nada (atómico)');
select lives_ok($$select public.set_commitment_owners('00000000-0000-0000-0000-0000000000c9',
  array['00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1']::uuid[])$$, 'los duplicados se ignoran');
select is((select count(*)::int from commitment_owners where commitment_id = '00000000-0000-0000-0000-0000000000c9'), 1, 'una sola vez cada responsable');
-- Biblioteca: cualquier https://
select lives_ok($$insert into public.exercises (sport, title, url) values ('futsal', 'Gemini', 'https://share.gemini.google/0O6OVHbxlzEx')$$,
  'la biblioteca acepta enlaces genéricos https://');
select throws_ok($$insert into public.exercises (sport, title, url) values ('futsal', 'Malo', 'javascript:alert(1)')$$,
  '23514', null, 'rechaza javascript:');
select throws_ok($$insert into public.exercises (sport, title, url) values ('futsal', 'Inseguro', 'http://ejemplo.com/x')$$,
  '23514', null, 'rechaza http:// (no seguro)');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.commitment_owners), 0, 'una cuenta desactivada no ve los responsables');
reset role;

delete from team_commitments where id = '00000000-0000-0000-0000-0000000000c9';
select is((select count(*)::int from commitment_owners where commitment_id = '00000000-0000-0000-0000-0000000000c9'), 0,
  'al borrar el objetivo se borran sus responsables');

select * from finish();
rollback;
