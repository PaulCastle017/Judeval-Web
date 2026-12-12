import { Link, useNavigate, useParams } from 'react-router-dom'
import { useStaff } from '../../lib/queries'
import { useAuth } from '../../auth/AuthProvider'
import { ErrorMessage, Spinner } from '../../components/ui'
import { Assignments } from './Assignments'

/** /equipo/:id · asignaciones de una persona del equipo técnico (se llega desde su nombre de responsable). */
export function StaffAssignmentsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const staff = useStaff()
  const person = staff.data?.find((s) => s.id === id)

  if (staff.isPending) return <Spinner />
  if (staff.isError) return <ErrorMessage error={staff.error} onRetry={staff.refetch} />
  if (!person) return <ErrorMessage message="No se ha encontrado a esa persona del equipo técnico." />

  return (
    <div className="stack">
      <button type="button" className="back-link btn-link" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>
        ← Volver
      </button>
      <header className="page-header">
        <div>
          <h1>📌 {id === profile?.id ? 'Mis asignaciones' : `Asignaciones de ${person.full_name || person.email}`}</h1>
          <p className="muted">Seguimientos pendientes y objetivos de los dos deportes.</p>
        </div>
        {id === profile?.id && (
          <Link to="/perfil" className="btn btn-ghost btn-small">
            Mi perfil
          </Link>
        )}
      </header>
      <section className="card">
        <Assignments profileId={id} />
      </section>
    </div>
  )
}
