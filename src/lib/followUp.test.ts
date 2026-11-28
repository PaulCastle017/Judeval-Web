import { describe, expect, it } from 'vitest'
import { ALL_OWNERS, canChangeOwner, isMine, ownerToValue, valueToOwner } from './followUp'

const note = { author_id: 'autor', follow_up_owner: 'resp' }

describe('canChangeOwner', () => {
  it('autor, responsable o admin pueden cambiarlo; otra persona no', () => {
    expect(canChangeOwner(note, 'autor', false)).toBe(true)
    expect(canChangeOwner(note, 'resp', false)).toBe(true)
    expect(canChangeOwner(note, 'otro', true)).toBe(true)
    expect(canChangeOwner(note, 'otro', false)).toBe(false)
  })
  it('si es de «Todos», cualquiera (todos son responsables)', () => {
    expect(canChangeOwner({ ...note, follow_up_owner: null }, 'otro', false)).toBe(true)
  })
  it('sin sesión, nadie', () => {
    expect(canChangeOwner({ ...note, follow_up_owner: null }, null, false)).toBe(false)
  })
})

describe('isMine («Los míos»)', () => {
  it('los asignados a mí y los de «Todos»', () => {
    expect(isMine({ follow_up_owner: 'yo' }, 'yo')).toBe(true)
    expect(isMine({ follow_up_owner: null }, 'yo')).toBe(true)
    expect(isMine({ follow_up_owner: 'otro' }, 'yo')).toBe(false)
  })
})

describe('selector de responsable', () => {
  it('«Todos» ↔ null', () => {
    expect(ownerToValue(null)).toBe(ALL_OWNERS)
    expect(valueToOwner(ALL_OWNERS)).toBeNull()
    expect(valueToOwner('id-1')).toBe('id-1')
    expect(ownerToValue('id-1')).toBe('id-1')
  })
})
