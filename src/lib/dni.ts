/**
 * DNI / NIE españoles: formato y letra de control (módulo 23).
 * DNI: 8 dígitos + letra. NIE: X, Y o Z + 7 dígitos + letra (X=0, Y=1, Z=2 delante).
 */
const LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE'
const NIE_PREFIX: Record<string, string> = { X: '0', Y: '1', Z: '2' }

/** Mayúsculas y sin espacios, puntos ni guiones: «12.345.678-z» → «12345678Z». */
export const normalizeDni = (value: string) => value.toUpperCase().replace(/[\s.-]/g, '')

/** Mensaje de error, o null si es un DNI/NIE válido. */
export function dniError(value: string): string | null {
  const v = normalizeDni(value)
  const match = /^(?:(\d{8})|([XYZ])(\d{7}))([A-Z])$/.exec(v)
  if (!match) return 'Escribe un DNI (8 números y letra) o un NIE (X, Y o Z, 7 números y letra)'
  const number = match[1] ?? NIE_PREFIX[match[2]] + match[3]
  if (LETTERS[Number(number) % 23] !== match[4]) return 'La letra no corresponde a ese número: revísalo'
  return null
}

/** «12345678Z» → «•••••678Z»: el DNI se muestra oculto salvo que se pulse «Mostrar». */
export const maskDni = (value: string) => `•••••${value.slice(-4)}`

// Imagen del DNI: el bucket solo acepta estos tipos y hasta 5 MB (también lo impone el servidor)
export const DNI_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
export const DNI_MAX_BYTES = 5 * 1024 * 1024

export function dniFileError(file: { type: string; size: number }): string | null {
  if (!DNI_FILE_TYPES.includes(file.type)) return 'Formato no admitido: usa una foto (JPG, PNG o WebP) o un PDF'
  if (file.size > DNI_MAX_BYTES) return 'El archivo pesa más de 5 MB'
  return null
}

/** Extensión para guardar el archivo según su tipo. */
export const dniFileExtension = (type: string) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' })[type] ?? 'bin'
