import { SPORT_LABELS } from './format'
import type { Enums } from '../types/database'

/** Valor del selector «Ámbito» para los compromisos de los dos deportes. */
export const SCHOOL_SCOPE = 'escuela'

/**
 * Ámbito de un compromiso: «Toda la escuela» (sport null), «Todo <deporte>» (sin categoría)
 * o el nombre de la categoría.
 */
export function commitmentScopeLabel(
  c: { sport: Enums<'sport_type'> | null; category_id: string | null },
  categoryNames: Map<string, string>,
): string {
  if (!c.sport) return '🏫 Toda la escuela'
  if (!c.category_id) return `Todo ${SPORT_LABELS[c.sport]}`
  return categoryNames.get(c.category_id) ?? '—'
}

/** Del valor del selector a las columnas: escuela → sin deporte ni categoría. */
export function scopeToColumns(scope: string, activeSport: Enums<'sport_type'>): { sport: Enums<'sport_type'> | null; category_id: string | null } {
  if (scope === SCHOOL_SCOPE) return { sport: null, category_id: null }
  return { sport: activeSport, category_id: scope || null }
}

/** Ámbito actual de un compromiso como valor del selector. */
export const columnsToScope = (c: { sport: Enums<'sport_type'> | null; category_id: string | null }) =>
  !c.sport ? SCHOOL_SCOPE : (c.category_id ?? '')
