import { describe, expect, it } from 'vitest'
import { ALL_OWNERS, canChangeOwner, isMine, ownerToValue, valueToOwner } from './owners'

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

describe('varios responsables (objetivos)', () => {
  it('asignado nominalmente y «Los míos» con listas', async () => {
    const { isAssignedTo, isMineList, toggleOwner } = await import('./owners')
    expect(isAssignedTo(['a', 'b'], 'b')).toBe(true)
    expect(isAssignedTo([], 'b')).toBe(false) // «Todos» no es nominal
    expect(isMineList([], 'b')).toBe(true) // «Todos» también me toca
    expect(isMineList(['a'], 'b')).toBe(false)
    expect(toggleOwner(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleOwner(['a', 'b'], 'a')).toEqual(['b'])
  })
})
