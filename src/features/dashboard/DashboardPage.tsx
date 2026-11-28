import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { staffName, unwrap, useCategories, usePlayers, useStaff } from '../../lib/queries'
import {
  addDays,
  endTime,
  formatDate,
  formatLongDate,
  formatTime,
  playerName,
  relativeDayLabel,
  SPORT_EMOJI,
  SPORT_LABELS,
  todayISO,
} from '../../lib/format'
import { parseExercises } from '../../lib/validation'
import { useAuth } from '../../auth/AuthProvider'
import { useSport } from '../../sport/SportProvider'
import { useWords } from '../../i18n/useWords'
import type { Sport } from '../../sport/storage'
import { isMine } from '../../lib/followUp'
import { FollowUpOwner } from '../players/FollowUpOwner'
import { InjuredPlayers } from './InjuredPlayers'
import { PendingCommitments } from './PendingCommitments'
import { EmptyState, ErrorMessage, Spinner } from '../../components/ui'
import { NoteForm } from '../players/Notes'
import { PollReminder } from './PollReminder'
import { UpcomingEvents } from './UpcomingEvents'
import { PendingReviews } from './PendingReviews'

const UPCOMING_DAYS = 14

export function DashboardPage() {
  const { profile } = useAuth()
  const sport = useSport()
  const today = todayISO()

  return (
    <div className="stack">
      <header className="dash-hello">
        <h1>Hola{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}</h1>
        <p className="muted">
          {formatLongDate(today)} · {SPORT_EMOJI[sport]} {SPORT_LABELS[sport]}
        </p>
      </header>

      <PollReminder sport={sport} />
      <UpcomingTrainings sport={sport} today={today} />
      <UpcomingEvents today={today} />
      <PendingReviews sport={sport} today={today} />
      <PendingFollowUps sport={sport} />
      <InjuredPlayers sport={sport} />
      <PendingCommitments sport={sport} />
    </div>
  )
}

function UpcomingTrainings({ sport, today }: { sport: Sport; today: string }) {
  const categories = useCategories(sport)
  const ids = categories.data?.map((c) => c.id) ?? []
  const until = addDays(today, UPCOMING_DAYS)
  const trainings = useQuery({
    enabled: categories.isSuccess,
    queryKey: ['sessions', 'upcoming', sport, today],
    queryFn: async () =>
      ids.length === 0
        ? []
        : unwrap(
            await supabase
              .from('training_sessions')
              .select('id, category_id, session_date, start_time, duration_minutes, exercises, attendance(count)')
              .in('category_id', ids)
              .gte('session_date', today)
              .lte('session_date', until)
              // Los ya finalizados (aunque sean de hoy) dejan de estar «programados»
              .is('finished_at', null)
              .order('session_date')
              .order('start_time', { nullsFirst: false })
              .limit(8),
          ),
  })
  const catName = new Map(categories.data?.map((c) => [c.id, c.name]))

  return (
    <section className="card">
      <div className="card-head">
        <h2>📅 Entrenamientos programados</h2>
        <Link to="/entrenamientos" className="btn btn-ghost btn-small">
          Ver todos
        </Link>
      </div>
      {(categories.isPending || trainings.isPending) && <Spinner />}
      {categories.isError && <ErrorMessage error={categories.error} onRetry={categories.refetch} />}
      {trainings.isError && <ErrorMessage error={trainings.error} onRetry={trainings.refetch} />}
      {trainings.isSuccess && trainings.data.length === 0 && (
        <div className="empty-cta">
          <EmptyState>No hay entrenamientos programados en los próximos {UPCOMING_DAYS} días.</EmptyState>
          <Link to="/entrenamientos/nuevo" className="btn btn-primary btn-small">
            + Crear entrenamiento
          </Link>
        </div>
      )}
      <ul className="list">
        {trainings.data?.map((t) => {
          const isToday = t.session_date === today
          const listTaken = (t.attendance[0]?.count ?? 0) > 0
          const exercises = parseExercises(t.exercises).length
          return (
            <li key={t.id} className="today-row">
              <span className="list-main">
                <span>
                  <strong className={isToday ? 'text-accent' : ''}>{relativeDayLabel(t.session_date, today)}</strong>
                  {t.start_time && (
                    <span className="muted">
                      {' '}
                      · {formatTime(t.start_time)}
                      {t.duration_minutes && `–${endTime(t.start_time, t.duration_minutes)}`}
                    </span>
                  )}
                </span>
                <span className="muted small">
                  {catName.get(t.category_id)}
                  {exercises > 0 && ` · ${exercises} ejercicio${exercises === 1 ? '' : 's'}`}
                  {listTaken && ' · lista pasada ✓'}
                </span>
              </span>
              {isToday ? (
                <Link className="btn btn-primary btn-small" to={`/asistencia?categoria=${t.category_id}&fecha=${t.session_date}`}>
                  {listTaken ? 'Ver lista' : 'Pasar lista'}
                </Link>
              ) : (
                <Link className="btn btn-small" to={`/entrenamientos/${t.id}`}>
                  Ver
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function PendingFollowUps({ sport }: { sport: Sport }) {
  const queryClient = useQueryClient()
  const w = useWords()
  const { profile } = useAuth()
  const [onlyMine, setOnlyMine] = useState(false)
  const staff = useStaff()
  const players = usePlayers(sport)
  const [adding, setAdding] = useState(false)
  const ids = players.data?.map((p) => p.id) ?? []

  const notes = useQuery({
    enabled: players.isSuccess,
    queryKey: ['notes', 'pending', sport],
    queryFn: async () =>
      ids.length === 0
        ? []
        : unwrap(
            await supabase
              .from('player_notes')
              .select('id, body, note_date, type, author_id, player_id, follow_up_owner')
              .eq('follow_up', true)
              .eq('follow_up_done', false)
              .in('player_id', ids)
              .order('note_date')
              .limit(30),
          ),
  })
  const resolve = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('set_note_follow_up_done', { p_note_id: id, p_done: true })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notes'] }),
  })
  const playerById = new Map(players.data?.map((p) => [p.id, p]))
  const mineCount = (notes.data ?? []).filter((n) => isMine(n, profile?.id)).length
  const visible = (notes.data ?? []).filter((n) => !onlyMine || isMine(n, profile?.id))

  return (
    <section className="card">
      <div className="card-head">
        <h2>🔔 Seguimientos pendientes</h2>
        {!adding && (
          <button className="btn btn-primary btn-small" onClick={() => setAdding(true)} aria-label="Nuevo seguimiento" title="Nuevo seguimiento">
            ➕ <span className="hide-xs">Nuevo</span>
          </button>
        )}
      </div>
      {adding && (
        <NoteForm playerOptions={players.data ?? []} initialType="observacion" initialFollowUp onDone={() => setAdding(false)} />
      )}
      {(players.isPending || notes.isPending) && <Spinner />}
      {players.isError && <ErrorMessage error={players.error} onRetry={players.refetch} />}
      {notes.isError && <ErrorMessage error={notes.error} onRetry={notes.refetch} />}
      {resolve.isError && <ErrorMessage message={toMessage(resolve.error)} />}
      {notes.isSuccess && notes.data.length > 0 && (
        <div className="chips" role="radiogroup" aria-label="Qué seguimientos ver">
          <button type="button" role="radio" aria-checked={!onlyMine} className={`chip${onlyMine ? '' : ' chip-on'}`} onClick={() => setOnlyMine(false)}>
            Todos ({notes.data.length})
          </button>
          <button type="button" role="radio" aria-checked={onlyMine} className={`chip${onlyMine ? ' chip-on' : ''}`} onClick={() => setOnlyMine(true)}>
            🙋 Los míos ({mineCount})
          </button>
        </div>
      )}
      {notes.isSuccess && notes.data.length === 0 && !adding && <EmptyState>No hay seguimientos pendientes.</EmptyState>}
      {notes.isSuccess && notes.data.length > 0 && visible.length === 0 && <EmptyState>No tienes seguimientos asignados.</EmptyState>}
      <ul className="list">
        {visible.map((n) => {
          const player = playerById.get(n.player_id)
          return (
            <li key={n.id} className="followup-row">
              <div>
                <Link to={`/jugadores/${n.player_id}`}>
                  <strong>{player ? playerName(player) : w.Player}</strong>
                </Link>{' '}
                <span className="muted small">
                  {formatDate(n.note_date)} · apuntado por {staffName(staff.data, n.author_id)}
                </span>
                <p className="clamp">{n.body}</p>
                <FollowUpOwner noteId={n.id} authorId={n.author_id} ownerId={n.follow_up_owner} />
              </div>
              <button className="btn btn-small" onClick={() => resolve.mutate(n.id)} disabled={resolve.isPending}>
                Resuelto
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
