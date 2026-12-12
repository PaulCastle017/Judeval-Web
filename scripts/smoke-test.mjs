// Prueba de humo end-to-end contra el Supabase LOCAL (npx supabase start).
// Ejercita las operaciones principales y los permisos usando la API real.
// Uso: npm run smoke
import { execSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const status = JSON.parse(execSync('npx supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
const URL = status.API_URL
const ANON = status.ANON_KEY
const SERVICE = status.SERVICE_ROLE_KEY
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL)) {
  console.error('Este script solo se ejecuta contra Supabase local.')
  process.exit(1)
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient(URL, SERVICE, opts)
const newClient = () => createClient(URL, ANON, opts)

let passed = 0
let failed = 0
function check(cond, label, extra) {
  if (cond) {
    passed++
    console.log(`  ✔ ${label}`)
  } else {
    failed++
    console.log(`  ✘ ${label}`, extra ?? '')
  }
}

const stamp = Date.now()
const ADMIN_EMAIL = `smoke-admin-${stamp}@test.local`
const COACH_EMAIL = `smoke-coach-${stamp}@test.local`
const PASS = 'Prueba1234'
const created = { users: [], gemExerciseId: null, voleyPlayerId: null, eventId: null, meetingId: null, playerId: null, reviewId: null, commitmentId: null, matchId: null, voleyMatchId: null, exerciseId: null, linkedReviewId: null }

async function callAdminFn(client, body) {
  const { data, error } = await client.functions.invoke('admin-users', { body })
  let status = 200
  let message = data?.error
  if (error) {
    status = error.context?.status ?? 0
    try {
      message = (await error.context.json()).error
    } catch {
      message = error.message
    }
  }
  return { status, data, message }
}

try {
  console.log('1. Preparar admin (bootstrap con service_role, como en el README)')
  const { data: au, error: auErr } = await service.auth.admin.createUser({ email: ADMIN_EMAIL, password: PASS, email_confirm: true })
  if (auErr) throw auErr
  created.users.push(au.user.id)
  await service.from('profiles').update({ role: 'admin', active: true, full_name: 'Admin Smoke' }).eq('id', au.user.id)

  const admin = newClient()
  const { error: loginErr } = await admin.auth.signInWithPassword({ email: ADMIN_EMAIL, password: PASS })
  check(!loginErr, 'admin inicia sesión', loginErr?.message)

  console.log('2. Edge Function admin-users')
  const createRes = await callAdminFn(admin, { action: 'create', email: COACH_EMAIL, full_name: 'Coach Smoke', role: 'coach', password: PASS })
  check(createRes.status === 200 && createRes.data?.user_id, 'admin crea un entrenador', createRes)
  const coachId = createRes.data?.user_id
  if (coachId) created.users.push(coachId)

  const dupRes = await callAdminFn(admin, { action: 'create', email: COACH_EMAIL, full_name: 'X', role: 'coach', password: PASS })
  check(dupRes.status === 409, 'email duplicado → 409', dupRes)
  const badRes = await callAdminFn(admin, { action: 'create', email: 'no-es-email', full_name: 'X', role: 'coach', password: PASS })
  check(badRes.status === 400, 'email no válido → 400', badRes)
  const weakRes = await callAdminFn(admin, { action: 'create', email: `x${stamp}@test.local`, full_name: 'X', role: 'coach', password: '123' })
  check(weakRes.status === 400, 'contraseña débil → 400', weakRes)

  const coach = newClient()
  const { error: coachLoginErr } = await coach.auth.signInWithPassword({ email: COACH_EMAIL, password: PASS })
  check(!coachLoginErr, 'el entrenador inicia sesión', coachLoginErr?.message)

  const coachFn = await callAdminFn(coach, { action: 'set_role', user_id: coachId, role: 'admin' })
  check(coachFn.status === 403, 'un entrenador NO puede usar admin-users → 403', coachFn)

  console.log('3. Operaciones del entrenador')
  const { data: cats, error: catErr } = await coach.from('categories').select('id, name, sport').eq('sport', 'futsal').order('sort_order')
  check(!catErr && cats.length >= 2, `lee categorías de fútbol sala (${cats?.length})`, catErr)
  const { data: voleyCats } = await coach.from('categories').select('id').eq('sport', 'voley').order('sort_order')
  check(voleyCats?.length >= 2, `existen categorías de voley (${voleyCats?.length})`)
  const { count: seeded } = await coach.from('players').select('*', { count: 'exact', head: true })
  check(seeded >= 24, `lee jugadores del seed (${seeded})`)
  const countBySport = async (sport) =>
    (
      await coach
        .from('players')
        .select('id, category:categories!inner(sport)', { count: 'exact', head: true })
        .eq('category.sport', sport)
    ).count
  const futsalPlayers = await countBySport('futsal')
  const voleyPlayers = await countBySport('voley')
  check(
    futsalPlayers >= 24 && futsalPlayers + voleyPlayers === seeded,
    `filtro por deporte: ${futsalPlayers} de fútbol sala + ${voleyPlayers} de voley = ${seeded}, sin solaparse`,
  )

  const { data: player, error: pErr } = await coach
    .from('players')
    .insert({ category_id: cats[0].id, first_name: 'Smoke', last_name: 'Test', position: 'portero' })
    .select()
    .single()
  check(!pErr && player.created_by === coachId, 'crea jugador (created_by = entrenador)', pErr)
  created.playerId = player?.id

  const { data: note, error: nErr } = await coach
    .from('player_notes')
    .insert({ player_id: player.id, type: 'conversacion', topic: 'bienestar', body: 'Conversación de prueba', follow_up: true })
    .select()
    .single()
  check(!nErr && note.author_id === coachId, 'crea nota de conversación con seguimiento', nErr)

  const { error: invalidNoteErr } = await coach.from('player_notes').insert({ player_id: player.id, body: '   ' })
  check(!!invalidNoteErr, 'rechaza nota vacía (CHECK en BD)')

  const today = new Date().toISOString().slice(0, 10)
  const { data: session, error: sErr } = await coach
    .from('training_sessions')
    .upsert({ category_id: cats[0].id, session_date: '2000-01-03', closing_question: '¿Qué ha hecho hoy el equipo para ayudarse?' }, { onConflict: 'category_id,session_date' })
    .select()
    .single()
  check(!sErr && session?.id, 'crea sesión de entrenamiento', sErr)
  const { error: aErr } = await coach
    .from('attendance')
    .upsert([{ session_id: session.id, player_id: player.id, status: 'presente' }], { onConflict: 'session_id,player_id' })
  check(!aErr, 'pasa lista', aErr)
  const { error: a2Err } = await coach
    .from('attendance')
    .upsert([{ session_id: session.id, player_id: player.id, status: 'justificado', comment: 'Examen' }], { onConflict: 'session_id,player_id' })
  check(!a2Err, 'corrige la asistencia (upsert)', a2Err)

  const { data: stats, error: stErr } = await coach.rpc('player_attendance_stats', { p_from: '2000-01-01', p_to: '2000-01-31' })
  const mine = stats?.find((s) => s.player_id === player.id)
  check(!stErr && mine?.justificado === 1 && mine?.total === 1, 'estadísticas de asistencia', stErr ?? stats)

  const { error: rpcErr } = await coach.rpc('set_note_follow_up_done', { p_note_id: note.id, p_done: true })
  check(!rpcErr, 'marca seguimiento como resuelto', rpcErr)

  const { data: reviewId, error: rErr } = await coach.rpc('save_review', {
    p_id: null,
    p_sport: 'futsal',
    p_review_date: today,
    p_body: 'Revisión libre de prueba',
    p_player_ids: [player.id],
  })
  check(!rErr && reviewId, 'crea revisión libre con jugador etiquetado (RPC save_review)', rErr)
  created.reviewId = reviewId
  const { data: tagged } = await coach.from('review_players').select('player_id').eq('review_id', reviewId)
  check(tagged?.length === 1 && tagged[0].player_id === player.id, 'la etiqueta del jugador queda guardada')

  const { data: training, error: tErr } = await coach
    .from('training_sessions')
    .insert({
      category_id: cats[0].id,
      session_date: '2030-01-07',
      start_time: '17:00',
      duration_minutes: 90,
      notes: 'Entrenamiento de prueba',
      exercises: [{ name: 'Rondo 4x2', minutes: 15, notes: '' }],
    })
    .select()
    .single()
  check(!tErr && training.exercises.length === 1, 'crea entrenamiento planificado con ejercicios', tErr)
  const { error: dupErr } = await coach.from('training_sessions').insert({ category_id: cats[0].id, session_date: '2030-01-07' })
  check(dupErr?.code === '23505', 'un segundo entrenamiento misma categoría y día se rechaza (23505)', dupErr)

  const { data: commitment, error: cErr } = await coach
    .from('team_commitments')
    .insert({ sport: 'futsal', title: 'Compromiso smoke', status: 'pendiente' })
    .select()
    .single()
  created.commitmentId = commitment?.id
  const { data: updatedC, error: cuErr } = await coach
    .from('team_commitments')
    .update({ status: 'cumplido' })
    .eq('id', commitment?.id)
    .select()
    .single()
  check(!cErr && !cuErr && updatedC?.status === 'cumplido', 'cambia el estado de un compromiso', cErr ?? cuErr)

  // Seguimiento con responsable: quien lo crea elige a otra persona; luego se pasa a «Todos»
  const { data: owned, error: ownErr } = await coach
    .from('player_notes')
    .insert({ player_id: player.id, body: 'Acompañamiento personalizado', follow_up: true, follow_up_owner: au.user.id })
    .select('id, follow_up_owner')
    .single()
  check(!ownErr && owned?.follow_up_owner === au.user.id, 'crea un seguimiento con responsable asignado a otra persona', ownErr)
  const { error: toAllErr } = await coach.rpc('set_note_follow_up_owner', { p_note_id: owned.id })
  const { data: ownedAfter } = await admin.from('player_notes').select('follow_up_owner').eq('id', owned.id).single()
  check(!toAllErr && ownedAfter?.follow_up_owner === null, 'el autor pasa el seguimiento a «Todos»', toAllErr)
  const { error: newsGoneErr } = await coach.rpc('player_last_news', { p_sport: 'futsal' })
  check(!!newsGoneErr, '«Sin noticias individuales» ya no existe en la base de datos')

  // Compromiso de toda la escuela: se ve desde los dos deportes
  const { data: school, error: schoolErr } = await admin.from('team_commitments').insert({ sport: null, title: 'Compromiso escuela smoke' }).select('id').single()
  check(!schoolErr, 'crea un compromiso de toda la escuela', schoolErr)
  created.schoolCommitmentId = school?.id
  const seenFrom = async (sp) =>
    ((await coach.from('team_commitments').select('id').or(`sport.eq.${sp},sport.is.null`)).data ?? []).some((c) => c.id === school?.id)
  check((await seenFrom('futsal')) && (await seenFrom('voley')), 'el compromiso de la escuela se ve en fútbol sala y en voley')
  const { error: ownersErr } = await coach.rpc('set_commitment_owners', { p_commitment_id: school.id, p_owner_ids: [coachId, au.user.id] })
  const { data: ownerRows } = await admin.from('team_commitments').select('commitment_owners(profile_id)').eq('id', school.id).single()
  check(!ownersErr && ownerRows?.commitment_owners?.length === 2, 'un objetivo con dos responsables (visible para el resto del staff)', ownersErr)

  const { data: gem, error: gemErr } = await coach
    .from('exercises')
    .insert({ sport: 'futsal', title: 'Gemini smoke', url: 'https://share.gemini.google/0O6OVHbxlzEx' })
    .select('id')
    .single()
  check(!gemErr, 'la biblioteca acepta un enlace genérico https (Gemini)', gemErr)
  created.gemExerciseId = gem?.id
  const { error: jsErr } = await coach.from('exercises').insert({ sport: 'futsal', title: 'Malo', url: 'javascript:alert(1)' })
  check(!!jsErr, 'la biblioteca rechaza enlaces javascript:')

  const { data: match, error: mErr } = await coach
    .from('matches')
    .insert({ category_id: cats[0].id, match_date: '2000-01-08', opponent: 'CD Smoke', venue: 'visitante', competition: 'Liga · J1' })
    .select()
    .single()
  check(!mErr && match?.id, 'crea un partido', mErr)
  created.matchId = match?.id
  const { error: sqErr } = await coach.rpc('set_match_squad', { p_match_id: match.id, p_player_ids: [player.id] })
  check(!sqErr, 'hace la convocatoria (RPC set_match_squad)', sqErr)
  const { error: mpErr } = await coach
    .from('match_players')
    .upsert([{ match_id: match.id, player_id: player.id, status: 'presente' }], { onConflict: 'match_id,player_id' })
  check(!mpErr, 'pasa lista en el partido', mpErr)
  const { error: halfErr } = await coach.from('matches').update({ goals_for: 2 }).eq('id', match.id)
  check(!!halfErr, 'rechaza un resultado a medias')
  const { error: resErr } = await coach.from('matches').update({ goals_for: 2, goals_against: 2 }).eq('id', match.id)
  check(!resErr, 'guarda el resultado', resErr)
  const { error: mdErr } = await coach.rpc('save_match_day', {
    p_match_id: match.id,
    p_marks: { [player.id]: 'presente' },
    p_goals_for: 3,
    p_goals_against: 2,
    p_sets: null,
  })
  const { data: mdRow } = await coach.from('matches').select('goals_for, match_players(status)').eq('id', match.id).single()
  check(!mdErr && mdRow?.goals_for === 3 && mdRow.match_players[0]?.status === 'presente', 'día de partido en una sola transacción (save_match_day)', mdErr ?? mdRow)
  const otherCat = cats.find((c) => c.id !== cats[0].id)
  if (otherCat) {
    const { error: catLockErr } = await coach.from('matches').update({ category_id: otherCat.id }).eq('id', match.id)
    check(catLockErr?.code === '23514', 'con convocatoria no se cambia la categoría del partido (23514)', catLockErr)
  }
  const { data: mStats, error: msErr } = await coach.rpc('player_match_stats', { p_from: '2000-01-01', p_to: '2000-01-31' })
  const myMatch = mStats?.find((r) => r.player_id === player.id)
  check(!msErr && myMatch?.called_up === 1 && myMatch?.presente === 1, 'estadísticas de partidos', msErr ?? mStats)

  const { error: pollErr } = await coach.from('poll_reminders').insert({ category_id: cats[0].id, slot_date: '2000-01-02' })
  check(!pollErr, 'marca la encuesta de WhatsApp como enviada', pollErr)
  const { error: pollDupErr } = await admin.from('poll_reminders').insert({ category_id: cats[0].id, slot_date: '2000-01-02' })
  check(pollDupErr?.code === '23505', 'otra persona no puede duplicarla (23505, la app lo trata como ya enviada)', pollDupErr)
  const { data: pollSeen } = await admin.from('poll_reminders').select('created_by').eq('slot_date', '2000-01-02')
  check(pollSeen?.[0]?.created_by === coachId, 'el resto del equipo ve quién la envió')
  const { data: undone, error: undoErr } = await coach.from('poll_reminders').delete().eq('slot_date', '2000-01-02').select()
  check(!undoErr && undone?.length === 1, 'deshace la marca de encuesta', undoErr)

  const { error: luErr } = await coach.rpc('set_match_lineup', { p_match_id: match.id, p_slots: { portero: player.id } })
  check(!luErr, 'alineación de fútbol sala (RPC set_match_lineup)', luErr)
  const { data: slotRow } = await coach.from('match_players').select('lineup_slot').eq('match_id', match.id).eq('player_id', player.id).single()
  check(slotRow?.lineup_slot === 'portero', 'el puesto en la alineación queda guardado')

  const { data: vMatch, error: vmErr } = await coach
    .from('matches')
    .insert({ category_id: voleyCats[0].id, match_date: '2000-01-09', opponent: 'CV Smoke' })
    .select()
    .single()
  check(!vmErr, 'crea un partido de voley', vmErr)
  created.voleyMatchId = vMatch?.id
  const sets31 = [{ for: 25, against: 20 }, { for: 20, against: 25 }, { for: 25, against: 22 }, { for: 25, against: 19 }]
  const { data: vSet, error: vsErr } = await coach.from('matches').update({ sets: sets31 }).eq('id', vMatch.id).select().single()
  check(!vsErr && vSet?.goals_for === 3 && vSet?.goals_against === 1, 'voley: resultado por sets y 3-1 calculado en el servidor', vsErr ?? vSet)
  const { error: vBad } = await coach.from('matches').update({ sets: sets31.slice(0, 2) }).eq('id', vMatch.id)
  check(!!vBad, 'voley: rechaza un resultado con menos de 3 sets')

  // Voley: una alineación por cada uno de los 3 primeros sets
  const { data: vPlayer, error: vpErr } = await coach.from('players').insert({ category_id: voleyCats[0].id, first_name: 'Jugadora Smoke' }).select('id').single()
  check(!vpErr, 'crea una jugadora de voley', vpErr)
  created.voleyPlayerId = vPlayer?.id
  await coach.rpc('set_match_squad', { p_match_id: vMatch.id, p_player_ids: [vPlayer.id] })
  let setErr = null
  for (const n of [1, 2, 3]) {
    const { error } = await coach.rpc('set_match_set_lineup', { p_match_id: vMatch.id, p_set: n, p_slots: { [`p${n}`]: vPlayer.id } })
    setErr ??= error
  }
  const { data: setRows } = await coach.from('match_set_lineups').select('set_number, slot').eq('match_id', vMatch.id).order('set_number')
  check(!setErr && setRows?.map((r) => `${r.set_number}:${r.slot}`).join(',') === '1:p1,2:p2,3:p3', 'voley: alineaciones de los sets 1, 2 y 3', setErr ?? setRows)

  const { data: ex, error: exErr } = await coach
    .from('exercises')
    .insert({ sport: 'futsal', title: 'Rondo smoke', url: 'https://youtu.be/dQw4w9WgXcQ', tags: ['tecnica'], default_minutes: 10 })
    .select()
    .single()
  check(!exErr, 'biblioteca: guarda un ejercicio con vídeo', exErr)
  created.exerciseId = ex?.id
  const { error: trExErr } = await coach
    .from('training_sessions')
    .update({ exercises: [{ name: ex.title, minutes: 10, notes: '', exercise_id: ex.id, url: ex.url, tags: ex.tags }] })
    .eq('id', training.id)
  check(!trExErr, 'usa el ejercicio de la biblioteca en un entrenamiento', trExErr)
  await coach.from('exercises').update({ title: 'Rondo renombrado' }).eq('id', ex.id)
  const { data: trAfter } = await coach.from('training_sessions').select('exercises').eq('id', training.id).single()
  check(trAfter?.exercises?.[0]?.name === 'Rondo smoke', 'editar la biblioteca no altera el entrenamiento ya preparado')

  const { error: futureFinErr } = await coach.from('training_sessions').update({ finished_at: new Date().toISOString() }).eq('id', training.id)
  check(futureFinErr?.code === '23514', 'no se puede finalizar un entrenamiento futuro (23514)', futureFinErr)
  // Se pasa al pasado para poder finalizarlo (sin lista: puede cambiar de fecha y categoría)
  const { error: moveErr } = await coach.from('training_sessions').update({ session_date: '2000-01-10' }).eq('id', training.id)
  check(!moveErr, 'cambia la fecha de un entrenamiento sin lista', moveErr)
  const { error: finErr } = await coach.from('training_sessions').update({ finished_at: new Date().toISOString(), finished_by: coachId }).eq('id', training.id)
  check(!finErr, 'finaliza el entrenamiento', finErr)
  const { data: linkedId, error: lrErr } = await coach.rpc('save_review', {
    p_id: null,
    p_sport: 'futsal',
    p_review_date: '2030-01-07',
    p_body: 'Revisión al finalizar',
    p_player_ids: [player.id],
    p_training_session_id: training.id,
  })
  check(!lrErr && linkedId, 'crea la revisión vinculada al entrenamiento', lrErr)
  const { data: viaEvent } = await coach.from('training_sessions').select('staff_reviews(id)').eq('id', training.id).single()
  check(viaEvent?.staff_reviews?.[0]?.id === linkedId, 'el entrenamiento enlaza con su revisión')
  const { error: dupReviewErr } = await coach.rpc('save_review', {
    p_id: null,
    p_sport: 'futsal',
    p_review_date: '2030-01-07',
    p_body: 'Otra',
    p_player_ids: [],
    p_training_session_id: training.id,
  })
  check(dupReviewErr?.code === '23505', 'una sola revisión por entrenamiento (23505)', dupReviewErr)
  const { error: reopenErr } = await coach.from('training_sessions').update({ finished_at: null, finished_by: null }).eq('id', training.id)
  check(!reopenErr, 'reabre el entrenamiento', reopenErr)
  await service.from('training_sessions').delete().eq('id', training.id)
  const { data: orphan } = await coach.from('staff_reviews').select('id, training_session_id').eq('id', linkedId).single()
  check(orphan?.id === linkedId && orphan.training_session_id === null, 'al borrar el entrenamiento la revisión se conserva sin vínculo')
  created.linkedReviewId = linkedId

  console.log('3b. Calendario y actas')
  const { data: ev, error: evErr } = await coach
    .from('calendar_events')
    .insert({ title: 'Reunión smoke', kind: 'reunion', event_date: '2000-02-01', start_time: '19:00', end_time: '20:00' })
    .select()
    .single()
  check(!evErr && ev?.sport === null, 'crea un evento de club en el calendario', evErr)
  created.eventId = ev?.id
  const { data: evEdit, error: evEditErr } = await admin.from('calendar_events').update({ location: 'Sede' }).eq('id', ev.id).select().single()
  check(!evEditErr && evEdit?.location === 'Sede', 'otra persona del staff edita el evento', evEditErr)
  const { data: mt, error: mtErr } = await coach
    .from('meetings')
    .insert({ title: 'Acta smoke', meeting_date: '2000-02-01', event_id: ev.id, summary: 'Resumen', sections: [{ title: 'Punto 1', body: 'Texto' }] })
    .select()
    .single()
  check(!mtErr && mt?.sections?.length === 1, 'redacta un acta vinculada al evento', mtErr)
  created.meetingId = mt?.id
  const { data: mtSeen } = await admin.from('meetings').select('title, event_id').eq('id', mt.id).single()
  check(mtSeen?.event_id === ev.id, 'el acta es visible para todo el staff y queda vinculada')

  console.log('3c. DNI en Storage privado')
  // PNG de 1×1 px
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
  const dniPath = `${player.id}/smoke.png`
  const { error: upErr } = await coach.storage.from('dni').upload(dniPath, png, { contentType: 'image/png' })
  check(!upErr, 'sube la imagen del DNI al bucket privado', upErr)
  const { error: docErr } = await coach.from('player_documents').insert({ player_id: player.id, dni: '12345678Z', dni_image_path: dniPath, consent: true })
  check(!docErr, 'guarda el DNI con autorización', docErr)
  const { data: signed, error: signErr } = await coach.storage.from('dni').createSignedUrl(dniPath, 60)
  const signedOk = signed ? (await fetch(signed.signedUrl)).ok : false
  check(!signErr && signedOk, 'el staff ve la imagen con un enlace temporal', signErr)
  const { data: publicUrl } = service.storage.from('dni').getPublicUrl(dniPath)
  check(!(await fetch(publicUrl.publicUrl)).ok, 'la imagen NO es accesible con un enlace público')
  const anonDl = await newClient().storage.from('dni').download(dniPath)
  check(!!anonDl.error, 'sin sesión no se puede descargar la imagen')
  const { error: badTypeErr } = await coach.storage.from('dni').upload(`${player.id}/x.txt`, new Blob(['hola'], { type: 'text/plain' }), { contentType: 'text/plain' })
  check(!!badTypeErr, 'el bucket rechaza archivos que no son imagen ni PDF')
  const { error: rmErr } = await coach.storage.from('dni').remove([dniPath])
  await coach.from('player_documents').delete().eq('player_id', player.id)
  const { data: left } = await service.storage.from('dni').list(player.id)
  check(!rmErr && (left ?? []).length === 0, 'borra la imagen del DNI', rmErr)

  console.log('4. Permisos negativos')
  const { error: roleErr } = await coach.from('profiles').update({ role: 'admin' }).eq('id', coachId)
  check(!!roleErr, 'el entrenador NO puede cambiarse el rol')
  const { data: delP } = await coach.from('players').delete().eq('id', player.id).select()
  check((delP ?? []).length === 0, 'el entrenador NO puede borrar jugadores')
  const { error: catInsErr } = await coach.from('categories').insert({ name: `Hack ${stamp}` })
  check(!!catInsErr, 'el entrenador NO puede crear categorías')

  const anon = newClient()
  const { error: anonErr } = await anon.from('players').select('id')
  check(!!anonErr, 'un usuario anónimo NO puede leer jugadores')
  const { error: signUpErr } = await anon.auth.signUp({ email: `intruso-${stamp}@test.local`, password: PASS })
  check(!!signUpErr, 'el registro público está desactivado', signUpErr?.message)

  console.log('5. Desactivar cuenta')
  const offRes = await callAdminFn(admin, { action: 'set_active', user_id: coachId, active: false })
  check(offRes.status === 200, 'admin desactiva al entrenador', offRes)
  const { data: afterOff } = await coach.from('players').select('id')
  check((afterOff ?? []).length === 0, 'la sesión de una cuenta desactivada ya no ve datos')
  const { error: reLoginErr } = await newClient().auth.signInWithPassword({ email: COACH_EMAIL, password: PASS })
  check(!!reLoginErr, 'una cuenta desactivada no puede iniciar sesión')
  const selfRes = await callAdminFn(admin, { action: 'set_active', user_id: au.user.id, active: false })
  check(selfRes.status === 400, 'el admin no puede desactivarse a sí mismo')
} catch (err) {
  failed++
  console.error('Error inesperado:', err)
} finally {
  console.log('6. Limpieza')
  if (created.reviewId) await service.from('staff_reviews').delete().eq('id', created.reviewId)
  if (created.linkedReviewId) await service.from('staff_reviews').delete().eq('id', created.linkedReviewId)
  if (created.commitmentId) await service.from('team_commitments').delete().eq('id', created.commitmentId)
  if (created.schoolCommitmentId) await service.from('team_commitments').delete().eq('id', created.schoolCommitmentId)
  if (created.matchId) await service.from('matches').delete().eq('id', created.matchId)
  if (created.voleyMatchId) await service.from('matches').delete().eq('id', created.voleyMatchId)
  if (created.voleyPlayerId) await service.from('players').delete().eq('id', created.voleyPlayerId)
  if (created.exerciseId) await service.from('exercises').delete().eq('id', created.exerciseId)
  if (created.gemExerciseId) await service.from('exercises').delete().eq('id', created.gemExerciseId)
  if (created.meetingId) await service.from('meetings').delete().eq('id', created.meetingId)
  if (created.eventId) await service.from('calendar_events').delete().eq('id', created.eventId)
  await service.from('poll_reminders').delete().eq('slot_date', '2000-01-02')
  await service.from('training_sessions').delete().eq('session_date', '2030-01-07')
  if (created.playerId) await service.from('players').delete().eq('id', created.playerId)
  await service.from('training_sessions').delete().eq('session_date', '2000-01-03')
  for (const id of created.users) await service.auth.admin.deleteUser(id)
  console.log(`\nResultado: ${passed} OK, ${failed} fallos`)
  process.exit(failed ? 1 : 0)
}
