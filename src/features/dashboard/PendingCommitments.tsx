import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { unwrap, useCategories } from '../../lib/queries'
import { commitmentScopeLabel } from '../../lib/commitments'
import { EmptyState, ErrorMessage, Spinner } from '../../components/ui'
import type { Sport } from '../../sport/storage'

const MAX_ROWS = 6

/**
 * Inicio · «⏳ Objetivos pendientes»: compromisos activos en «Objetivo Pendiente» del deporte
 * activo y de toda la escuela. Cada fila lleva al compromiso (el estado se cambia allí).
 */
export function PendingCommitments({ sport }: { sport: Sport }) {
  const categories = useCategories(sport)
  const pending = useQuery({
    queryKey: ['commitments', 'pending', sport],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('team_commitments')
          .select('id, title, sport, category_id')
          .eq('status', 'pendiente')
          .eq('active', true)
          .or(`sport.eq.${sport},sport.is.null`)
          .order('sort_order')
          .order('created_at'),
      ),
  })
  const catName = new Map(categories.data?.map((c) => [c.id, c.name]))
  const rows = (pending.data ?? []).slice(0, MAX_ROWS)

  return (
    <section className="card">
      <div className="card-head">
        <h2>⏳ Objetivos pendientes</h2>
        <Link to="/compromisos?estado=pendiente" className="btn btn-ghost btn-small">
          Ver todos
        </Link>
      </div>
      {pending.isPending && <Spinner />}
      {pending.isError && <ErrorMessage error={pending.error} onRetry={pending.refetch} />}
      {pending.isSuccess && pending.data.length === 0 && <EmptyState>Ningún objetivo pendiente. 🎉</EmptyState>}
      {rows.length > 0 && (
        <ul className="list">
          {rows.map((c) => (
            <li key={c.id}>
              <Link to={`/compromisos?estado=pendiente#compromiso-${c.id}`} className="list-link">
                <strong className="list-main">{c.title}</strong>
                <span className={`badge ${c.sport ? 'badge-neutral' : 'badge-info'}`}>{commitmentScopeLabel(c, catName)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(pending.data?.length ?? 0) > MAX_ROWS && <p className="muted small">Y {pending.data!.length - MAX_ROWS} más en Compromisos.</p>}
    </section>
  )
}
