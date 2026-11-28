import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { staffName, unwrap, useStaff } from '../../lib/queries'
import { ALL_OWNERS, canChangeOwner, ownerToValue, valueToOwner } from '../../lib/followUp'
import { useAuth } from '../../auth/AuthProvider'
import { useWords } from '../../i18n/useWords'
import { Badge, ErrorMessage } from '../../components/ui'

/** Desplegable de responsable: «Todos los entrenadores» + el staff activo (la sesión actual marcada «yo»). */
export function OwnerSelect({ value, onChange, autoFocus }: { value: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  const staff = useStaff()
  const { profile } = useAuth()
  const w = useWords()
  const active = (staff.data ?? []).filter((s) => s.active)
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Responsable del seguimiento" autoFocus={autoFocus}>
      <option value={ALL_OWNERS}>
        👥 {w.All} {w.thePl} {w.coaches}
      </option>
      {active.map((s) => (
        <option key={s.id} value={s.id}>
          {s.full_name || s.email}
          {s.id === profile?.id ? ' (yo)' : ''}
        </option>
      ))}
    </select>
  )
}

/**
 * Responsable de un seguimiento, visible en Inicio y en la ficha del jugador. Quien puede
 * (autor, responsable, cualquiera si es de «Todos», o admin) lo cambia aquí mismo.
 */
export function FollowUpOwner({ noteId, authorId, ownerId }: { noteId: string; authorId: string | null; ownerId: string | null }) {
  const queryClient = useQueryClient()
  const { profile, isAdmin } = useAuth()
  const staff = useStaff()
  const w = useWords()
  const [editing, setEditing] = useState(false)
  const allowed = canChangeOwner({ author_id: authorId, follow_up_owner: ownerId }, profile?.id, isAdmin)

  const change = useMutation({
    mutationFn: async (value: string) =>
      unwrap(await supabase.rpc('set_note_follow_up_owner', { p_note_id: noteId, p_owner: valueToOwner(value) ?? undefined })),
    onSuccess: async () => {
      setEditing(false)
      await queryClient.invalidateQueries({ queryKey: ['notes'] })
    },
  })

  if (editing) {
    return (
      <span className="owner-edit">
        <OwnerSelect value={ownerToValue(ownerId)} onChange={(v) => change.mutate(v)} autoFocus />
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(false)} disabled={change.isPending}>
          Cancelar
        </button>
        {change.isError && <ErrorMessage message={toMessage(change.error)} />}
      </span>
    )
  }
  return (
    <span className="row-tight owner">
      <Badge tone={ownerId ? 'info' : 'neutral'}>{ownerId ? `👤 ${staffName(staff.data, ownerId)}` : `👥 ${w.All}`}</Badge>
      {allowed && (
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(true)} aria-label="Cambiar responsable">
          Cambiar
        </button>
      )}
    </span>
  )
}
