/**
 * Responsables de seguimientos y objetivos.
 *  · Seguimiento: un entrenador concreto o «Todos» (follow_up_owner null). Mismas reglas que
 *    la RPC set_note_follow_up_owner.
 *  · Objetivo: uno o varios entrenadores, o «Todos» (sin filas en commitment_owners).
 * En los dos casos, «Todos» significa todo el equipo técnico.
 */
export const ALL_OWNERS = 'todos'

type FollowUpNote = { author_id: string | null; follow_up_owner: string | null }

/** Seguimiento: lo cambian el autor, el responsable actual, cualquiera si es de «Todos», o un admin. */
export function canChangeOwner(note: FollowUpNote, userId: string | null | undefined, isAdmin: boolean): boolean {
  if (!userId) return false
  return isAdmin || note.author_id === userId || note.follow_up_owner === userId || note.follow_up_owner === null
}

/** Lista de responsables a partir de un seguimiento (null = «Todos» → lista vacía). */
export const followUpOwners = (owner: string | null): string[] => (owner ? [owner] : [])

/** ¿Asignado nominalmente a esa persona? (lo de «Todos» no cuenta aquí). */
export const isAssignedTo = (owners: string[], userId: string | null | undefined) => !!userId && owners.includes(userId)

/** «Los míos»: lo asignado a mí y lo de «Todos» (también me toca). */
export const isMineList = (owners: string[], userId: string | null | undefined) => !!userId && (owners.length === 0 || owners.includes(userId))

/** Seguimiento: «Los míos». */
export const isMine = (note: { follow_up_owner: string | null }, userId: string | null | undefined) =>
  isMineList(followUpOwners(note.follow_up_owner), userId)

/** Selector único ('todos' o el id) ↔ columna (null o el id). */
export const ownerToValue = (owner: string | null) => owner ?? ALL_OWNERS
export const valueToOwner = (value: string) => (value === ALL_OWNERS || value === '' ? null : value)

/** Selector múltiple: alternar una persona. Marcar a alguien deja de ser «Todos»; vaciarlo vuelve a «Todos». */
export const toggleOwner = (owners: string[], id: string) => (owners.includes(id) ? owners.filter((o) => o !== id) : [...owners, id])
