/**
 * Responsable de un seguimiento: un entrenador concreto o «Todos los entrenadores» (owner null).
 * Mismas reglas que la RPC set_note_follow_up_owner de la base de datos.
 */
export const ALL_OWNERS = 'todos'

type FollowUpNote = { author_id: string | null; follow_up_owner: string | null }

/** Lo pueden cambiar el autor, el responsable actual, cualquiera si es de «Todos», o un admin. */
export function canChangeOwner(note: FollowUpNote, userId: string | null | undefined, isAdmin: boolean): boolean {
  if (!userId) return false
  return isAdmin || note.author_id === userId || note.follow_up_owner === userId || note.follow_up_owner === null
}

/** «Los míos»: los que tengo asignados y los de «Todos» (también me tocan). */
export const isMine = (note: { follow_up_owner: string | null }, userId: string | null | undefined) =>
  !!userId && (note.follow_up_owner === userId || note.follow_up_owner === null)

/** Valor del selector ('todos' o el id) ↔ columna (null o el id). */
export const ownerToValue = (owner: string | null) => owner ?? ALL_OWNERS
export const valueToOwner = (value: string) => (value === ALL_OWNERS || value === '' ? null : value)
