import { Link } from 'react-router-dom'
import { useCategories, usePlayers } from '../../lib/queries'
import { playerName } from '../../lib/format'
import { inRoster } from '../../lib/roster'
import { useWords } from '../../i18n/useWords'
import { EmptyState, ErrorMessage, Spinner } from '../../components/ui'
import type { Sport } from '../../sport/storage'

/**
 * Inicio · «🩹 Lesionados / Lesionadas» del deporte activo, para no olvidarse de ellos.
 * El estado se marca y desmarca en la ficha del jugador (como siempre).
 */
export function InjuredPlayers({ sport }: { sport: Sport }) {
  const w = useWords()
  const players = usePlayers(sport)
  const categories = useCategories(sport)
  const catName = new Map(categories.data?.map((c) => [c.id, c.name]))
  const injured = (players.data ?? []).filter((p) => p.status === 'lesionado' && inRoster(p, p.category_id))

  return (
    <section className="card">
      <div className="card-head">
        <h2>🩹 {w.InjuredPl}</h2>
        {injured.length > 0 && (
          <Link to="/jugadores?estado=lesionado" className="btn btn-ghost btn-small">
            Ver todos
          </Link>
        )}
      </div>
      {players.isPending && <Spinner />}
      {players.isError && <ErrorMessage error={players.error} onRetry={players.refetch} />}
      {players.isSuccess && injured.length === 0 && <EmptyState>Nadie de baja por lesión ahora mismo. 💪</EmptyState>}
      {injured.length > 0 && (
        <ul className="list">
          {injured.map((p) => (
            <li key={p.id}>
              <Link to={`/jugadores/${p.id}`} className="list-link">
                <span className="list-main">
                  <span>
                    <strong>{playerName(p)}</strong>
                    <span className="muted small"> · {catName.get(p.category_id) ?? '—'}</span>
                  </span>
                  {p.physical_considerations && <span className="clamp small">{p.physical_considerations}</span>}
                </span>
                <span className="badge badge-warn">{w.Injured}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
