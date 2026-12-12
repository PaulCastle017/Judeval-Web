import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { unwrap } from '../../lib/queries'
import { COMMITMENT_STATUS_LABELS, formatDate, playerName, SPORT_EMOJI, SPORT_LABELS } from '../../lib/format'
import { commitmentScopeLabel } from '../../lib/commitments'
import { isAssignedTo } from '../../lib/owners'
import { useSport } from '../../sport/SportProvider'
import { Badge, EmptyState, ErrorMessage, Spinner } from '../../components/ui'
import type { Enums } from '../../types/database'

type Status = Enums<'commitment_status'>
const STATUS_TONE: Record<Status, string> = { pendiente: 'warn', cumplido: 'success', no_conseguido: 'danger' }
const STATUS_ICON: Record<Status, string> = { pendiente: '⏳', cumplido: '✅', no_conseguido: '❌' }

/**
 * Asignaciones de una persona del equipo técnico (Mi perfil y /equipo/:id):
 * seguimientos pendientes y objetivos de los DOS deportes asignados nominalmente,
 * y aparte, plegado, lo pendiente asignado a «Todos».
 */
export function Assignments({ profileId }: { profileId: string }) {
  const activeSport = useSport()
  const followUps = useQuery({
    queryKey: ['notes', 'assigned', profileId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('player_notes')
          .select('id, body, note_date, follow_up_owner, player:players(id, first_name, last_name, display_name, category:categories(name, sport))')
          .eq('follow_up', true)
          .eq('follow_up_done', false)
          .or(`follow_up_owner.eq.${profileId},follow_up_owner.is.null`)
          .order('note_date'),
      ),
  })
  const commitments = useQuery({
    queryKey: ['commitments', 'assigned', profileId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('team_commitments')
          .select('id, title, description, status, sport, category_id, sort_order, category:categories(name), commitment_owners(profile_id)')
          .eq('active', true)
          .order('sort_order'),
      ),
  })

  if (followUps.isPending || commitments.isPending) return <Spinner />
  if (followUps.isError) return <ErrorMessage error={followUps.error} onRetry={followUps.refetch} />
  if (commitments.isError) return <ErrorMessage error={commitments.error} onRetry={commitments.refetch} />

  const myFollowUps = followUps.data.filter((n) => n.follow_up_owner === profileId)
  const teamFollowUps = followUps.data.filter((n) => n.follow_up_owner === null)
  const withOwners = commitments.data.map((c) => ({ ...c, owners: c.commitment_owners.map((o) => o.profile_id) }))
  // Primero los pendientes; dentro, por el orden de Compromisos
  const rank = (s: Status) => (s === 'pendiente' ? 0 : 1)
  const myCommitments = withOwners.filter((c) => isAssignedTo(c.owners, profileId)).sort((a, b) => rank(a.status) - rank(b.status))
  const teamCommitments = withOwners.filter((c) => c.owners.length === 0 && c.status === 'pendiente')
  const teamCount = teamFollowUps.length + teamCommitments.length

  return (
    <div className="stack assignments">
      <section className="stack-sm">
        <h3>🔔 Seguimientos ({myFollowUps.length})</h3>
        {myFollowUps.length === 0 ? <EmptyState>Sin seguimientos asignados.</EmptyState> : <FollowUpList notes={myFollowUps} />}
      </section>
      <section className="stack-sm">
        <h3>⏳ Objetivos ({myCommitments.length})</h3>
        {myCommitments.length === 0 ? <EmptyState>Sin objetivos asignados.</EmptyState> : <CommitmentList items={myCommitments} activeSport={activeSport} />}
      </section>
      <details className="team-assignments">
        <summary>
          👥 Para todo el equipo <span className="muted small">({teamCount} pendientes)</span>
        </summary>
        <div className="stack-sm">
          {teamFollowUps.length > 0 && <FollowUpList notes={teamFollowUps} />}
          {teamCommitments.length > 0 && <CommitmentList items={teamCommitments} activeSport={activeSport} />}
          {teamCount === 0 && <EmptyState>Nada pendiente para todo el equipo.</EmptyState>}
        </div>
      </details>
    </div>
  )
}

type FollowUpRow = {
  id: string
  body: string
  note_date: string
  player: { id: string; first_name: string; last_name: string; display_name: string; category: { name: string; sport: Enums<'sport_type'> } | null } | null
}

function FollowUpList({ notes }: { notes: FollowUpRow[] }) {
  return (
    <ul className="list">
      {notes.map((n) => (
        <li key={n.id} className="followup-row">
          <div className="list-main">
            <span>
              {n.player && (
                <Link to={`/jugadores/${n.player.id}`}>
                  <strong>
                    {n.player.category && <span aria-hidden="true">{SPORT_EMOJI[n.player.category.sport]} </span>}
                    {playerName(n.player)}
                  </strong>
                </Link>
              )}{' '}
              <span className="muted small">
                {n.player?.category?.name} · {formatDate(n.note_date)}
              </span>
            </span>
            <p className="clamp">{n.body}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

type CommitmentRow = {
  id: string
  title: string
  description: string
  status: Status
  sport: Enums<'sport_type'> | null
  category_id: string | null
  category: { name: string } | null
}

function CommitmentList({ items, activeSport }: { items: CommitmentRow[]; activeSport: Enums<'sport_type'> }) {
  return (
    <ul className="list">
      {items.map((c) => {
        const names = new Map(c.category_id && c.category ? [[c.category_id, c.category.name]] : [])
        // Compromisos solo muestra los del deporte activo (y los de toda la escuela)
        const reachable = !c.sport || c.sport === activeSport
        return (
          <li key={c.id} className="followup-row">
            <div className="list-main">
              <span className="row-tight">
                <Badge tone={STATUS_TONE[c.status]}>
                  {STATUS_ICON[c.status]} {COMMITMENT_STATUS_LABELS[c.status].replace('Objetivo ', '')}
                </Badge>
                {reachable ? (
                  <Link to={`/compromisos#compromiso-${c.id}`}>
                    <strong>{c.title}</strong>
                  </Link>
                ) : (
                  <strong>{c.title}</strong>
                )}
                <span className="badge badge-neutral">
                  {c.sport && !reachable ? `${SPORT_EMOJI[c.sport]} ` : ''}
                  {commitmentScopeLabel(c, names)}
                </span>
              </span>
              {!reachable && (
                <span className="muted small">
                  De {SPORT_LABELS[c.sport!]}: cambia de deporte para abrirlo en Compromisos.{c.description ? ` ${c.description}` : ''}
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
