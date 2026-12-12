import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { unwrap } from '../../lib/queries'
import { canChangeOwner, followUpOwners, ownerToValue, valueToOwner } from '../../lib/owners'
import { useAuth } from '../../auth/AuthProvider'
import { ErrorMessage } from '../../components/ui'
import { OwnerBadges, OwnerPicker } from '../../components/Owners'

/**
 * Responsable de un seguimiento, visible en Inicio y en la ficha del jugador. Quien puede
 * (autor, responsable, cualquiera si es de «Todos», o admin) lo cambia aquí mismo.
 */
export function FollowUpOwner({ noteId, authorId, ownerId }: { noteId: string; authorId: string | null; ownerId: string | null }) {
  const queryClient = useQueryClient()
  const { profile, isAdmin } = useAuth()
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
        <OwnerPicker mode="single" value={ownerToValue(ownerId)} onChange={(v) => change.mutate(v)} autoFocus />
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(false)} disabled={change.isPending}>
          Cancelar
        </button>
        {change.isError && <ErrorMessage message={toMessage(change.error)} />}
      </span>
    )
  }
  return (
    <span className="row-tight owner">
      <OwnerBadges owners={followUpOwners(ownerId)} />
      {allowed && (
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(true)} aria-label="Cambiar responsable">
          Cambiar
        </button>
      )}
    </span>
  )
}
