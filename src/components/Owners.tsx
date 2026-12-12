import { Link } from 'react-router-dom'
import { staffName, useStaff } from '../lib/queries'
import { ALL_OWNERS, toggleOwner } from '../lib/owners'
import { useAuth } from '../auth/AuthProvider'
import { useWords } from '../i18n/useWords'

/**
 * Responsables (seguimientos y objetivos): «👤 Nombre» por cada uno o «👥 Todos/Todas».
 * Cada nombre enlaza a la vista de asignaciones de esa persona (/equipo/:id).
 */
export function OwnerBadges({ owners }: { owners: string[] }) {
  const staff = useStaff()
  const w = useWords()
  if (owners.length === 0) return <span className="badge badge-neutral">👥 {w.All}</span>
  return (
    <>
      {owners.map((id) => (
        <Link key={id} to={`/equipo/${id}`} className="badge badge-info owner-link" title="Ver sus asignaciones">
          👤 {staffName(staff.data, id)}
        </Link>
      ))}
    </>
  )
}

/** Staff activo para elegir responsable (la sesión actual, marcada «yo»). */
function useActiveStaff() {
  const staff = useStaff()
  const { profile } = useAuth()
  return (staff.data ?? []).filter((s) => s.active).map((s) => ({ id: s.id, label: `${s.full_name || s.email}${s.id === profile?.id ? ' (yo)' : ''}` }))
}

/**
 * Selector de responsable.
 *  · single (seguimientos): desplegable con «Todos» y una persona.
 *  · multiple (objetivos): chips; «Todos» = nadie marcado; marcar a alguien deja de ser «Todos».
 */
export function OwnerPicker(
  props:
    | { mode: 'single'; value: string; onChange: (value: string) => void; autoFocus?: boolean }
    | { mode: 'multiple'; value: string[]; onChange: (value: string[]) => void },
) {
  const w = useWords()
  const people = useActiveStaff()
  const all = `👥 ${w.All} ${w.thePl} ${w.coaches}`

  if (props.mode === 'single') {
    return (
      <select value={props.value} onChange={(e) => props.onChange(e.target.value)} aria-label="Responsable del seguimiento" autoFocus={props.autoFocus}>
        <option value={ALL_OWNERS}>{all}</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    )
  }

  const { value, onChange } = props
  return (
    <div className="chips" role="group" aria-label="Responsables">
      <button type="button" className={`chip${value.length === 0 ? ' chip-on' : ''}`} aria-pressed={value.length === 0} onClick={() => onChange([])}>
        {all}
      </button>
      {people.map((p) => {
        const on = value.includes(p.id)
        return (
          <button key={p.id} type="button" className={`chip${on ? ' chip-on' : ''}`} aria-pressed={on} onClick={() => onChange(toggleOwner(value, p.id))}>
            {on ? '✓ ' : ''}
            {p.label}
          </button>
        )
      })}
    </div>
  )
}
