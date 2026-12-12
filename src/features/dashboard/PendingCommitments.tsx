import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { unwrap, useCategories } from '../../lib/queries'
import { commitmentScopeLabel } from '../../lib/commitments'
import { isMineList } from '../../lib/owners'
import { useAuth } from '../../auth/AuthProvider'
import { EmptyState, ErrorMessage, Spinner } from '../../components/ui'
import { OwnerBadges } from '../../components/Owners'
import type { Sport } from '../../sport/storage'

const MAX_ROWS = 6

/**
 * Inicio · «⏳ Objetivos pendientes»: compromisos activos en «Objetivo Pendiente» del deporte
 * activo y de toda la escuela, con sus responsables (uno o varios, o «Todos») y el filtro
 * «Los míos», como en Seguimientos. Cada fila lleva al compromiso (el estado se cambia allí).
 */
export function PendingCommitments({ sport }: { sport: Sport }) {
  const { profile } = useAuth()
  const [onlyMine, setOnlyMine] = useState(false)
  const categories = useCategories(sport)
  const pending = useQuery({
    queryKey: ['commitments', 'pending', sport],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('team_commitments')
          .select('id, title, sport, category_id, commitment_owners(profile_id)')
          .eq('status', 'pendiente')
          .eq('active', true)
          .or(`sport.eq.${sport},sport.is.null`)
          .order('sort_order')
          .order('created_at'),
      ),
  })
  const catName = new Map(categories.data?.map((c) => [c.id, c.name]))
  const all = (pending.data ?? []).map((c) => ({ ...c, owners: c.commitment_owners.map((o) => o.profile_id) }))
  const mineCount = all.filter((c) => isMineList(c.owners, profile?.id)).length
  const visible = all.filter((c) => !onlyMine || isMineList(c.owners, profile?.id))
  const rows = visible.slice(0, MAX_ROWS)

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
      {all.length > 0 && (
        <div className="chips" role="radiogroup" aria-label="Qué objetivos ver">
          <button type="button" role="radio" aria-checked={!onlyMine} className={`chip${onlyMine ? '' : ' chip-on'}`} onClick={() => setOnlyMine(false)}>
            Todos ({all.length})
          </button>
          <button type="button" role="radio" aria-checked={onlyMine} className={`chip${onlyMine ? ' chip-on' : ''}`} onClick={() => setOnlyMine(true)}>
            🙋 Los míos ({mineCount})
          </button>
        </div>
      )}
      {pending.isSuccess && all.length === 0 && <EmptyState>Ningún objetivo pendiente. 🎉</EmptyState>}
      {pending.isSuccess && all.length > 0 && visible.length === 0 && <EmptyState>No tienes objetivos asignados.</EmptyState>}
      {rows.length > 0 && (
        <ul className="list">
          {rows.map((c) => (
            <li key={c.id} className="followup-row commitment-row">
              <div className="list-main">
                <span className="row-tight">
                  <Link to={`/compromisos?estado=pendiente#compromiso-${c.id}`}>
                    <strong>{c.title}</strong>
                  </Link>
                  <span className={`badge ${c.sport ? 'badge-neutral' : 'badge-info'}`}>{commitmentScopeLabel(c, catName)}</span>
                </span>
                <span className="row-tight owner">
                  <OwnerBadges owners={c.owners} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {visible.length > MAX_ROWS && <p className="muted small">Y {visible.length - MAX_ROWS} más en Compromisos.</p>}
    </section>
  )
}
