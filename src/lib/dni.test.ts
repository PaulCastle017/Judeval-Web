import { describe, expect, it } from 'vitest'
import { dniError, dniFileError, maskDni, normalizeDni } from './dni'

describe('DNI / NIE', () => {
  it('acepta DNI y NIE con la letra correcta', () => {
    expect(dniError('12345678Z')).toBeNull()
    expect(dniError('00000000T')).toBeNull()
    expect(dniError('X1234567L')).toBeNull() // X → 0 · 01234567 % 23 = 19 → L
    expect(dniError('Y1234567X')).toBeNull() // Y → 1 · 11234567 % 23 = 10 → X
  })
  it('normaliza mayúsculas, puntos, guiones y espacios', () => {
    expect(normalizeDni(' 12.345.678-z ')).toBe('12345678Z')
    expect(dniError('12.345.678-z')).toBeNull()
  })
  it('rechaza la letra equivocada', () => {
    expect(dniError('12345678A')).toMatch(/letra no corresponde/)
    expect(dniError('X1234567A')).toMatch(/letra no corresponde/)
  })
  it('rechaza formatos que no son DNI ni NIE', () => {
    expect(dniError('1234567Z')).toMatch(/DNI/)
    expect(dniError('A1234567Z')).toMatch(/DNI/)
    expect(dniError('ABC')).toMatch(/DNI/)
  })
  it('se muestra enmascarado', () => {
    expect(maskDni('12345678Z')).toBe('•••••678Z')
  })
})

describe('archivo del DNI', () => {
  it('admite fotos y PDF de hasta 5 MB', () => {
    expect(dniFileError({ type: 'image/jpeg', size: 1_000_000 })).toBeNull()
    expect(dniFileError({ type: 'application/pdf', size: 5 * 1024 * 1024 })).toBeNull()
  })
  it('rechaza otros formatos y archivos grandes', () => {
    expect(dniFileError({ type: 'image/heic', size: 1000 })).toMatch(/Formato/)
    expect(dniFileError({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/)
  })
})
