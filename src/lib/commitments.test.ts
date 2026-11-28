import { describe, expect, it } from 'vitest'
import { columnsToScope, commitmentScopeLabel, SCHOOL_SCOPE, scopeToColumns } from './commitments'

const names = new Map([['cat-1', 'Cadetes']])

describe('ámbito de los compromisos', () => {
  it('etiqueta: escuela, todo el deporte o la categoría', () => {
    expect(commitmentScopeLabel({ sport: null, category_id: null }, names)).toBe('🏫 Toda la escuela')
    expect(commitmentScopeLabel({ sport: 'voley', category_id: null }, names)).toBe('Todo Voley')
    expect(commitmentScopeLabel({ sport: 'futsal', category_id: 'cat-1' }, names)).toBe('Cadetes')
  })
  it('del selector a las columnas: escuela sin deporte ni categoría', () => {
    expect(scopeToColumns(SCHOOL_SCOPE, 'futsal')).toEqual({ sport: null, category_id: null })
    expect(scopeToColumns('', 'voley')).toEqual({ sport: 'voley', category_id: null })
    expect(scopeToColumns('cat-1', 'futsal')).toEqual({ sport: 'futsal', category_id: 'cat-1' })
  })
  it('y de vuelta', () => {
    expect(columnsToScope({ sport: null, category_id: null })).toBe(SCHOOL_SCOPE)
    expect(columnsToScope({ sport: 'futsal', category_id: null })).toBe('')
    expect(columnsToScope({ sport: 'futsal', category_id: 'cat-1' })).toBe('cat-1')
  })
})
