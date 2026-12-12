/**
 * Enlaces de la biblioteca de ejercicios: cualquier https://. YouTube e Instagram tienen
 * tratamiento propio (miniatura y vídeo incrustado sin cookies, o botón de Instagram); el resto
 * (p. ej. Gemini) se muestra como tarjeta con el dominio y se abre en una pestaña nueva.
 */
export type VideoInfo =
  | { kind: 'youtube'; id: string; thumbnail: string; embed: string; url: string; host: string }
  | { kind: 'instagram'; url: string; host: string }
  | { kind: 'link'; url: string; host: string }

// Misma regla que la base de datos (CHECK de exercises.url): https, dominio con punto, sin espacios
export const SAFE_LINK_URL = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(:[0-9]+)?(\/[^\s<>"]*)?$/i
export const MAX_LINK_LENGTH = 500

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const YT_HOSTS = ['youtube.com', 'youtu.be']

/** Dominio legible: sin «www.» ni «m.» (share.gemini.google, instagram.com…). */
export const linkHost = (url: URL) => url.hostname.replace(/^(www|m)\./, '')

export function parseLink(raw: string | null | undefined): VideoInfo | null {
  const value = raw?.trim() ?? ''
  if (!value || value.length > MAX_LINK_LENGTH || !SAFE_LINK_URL.test(value)) return null
  let u: URL
  try {
    u = new URL(value)
  } catch {
    return null
  }
  if (u.protocol !== 'https:') return null
  const host = linkHost(u)
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) return { kind: 'instagram', url: u.toString(), host }

  if (YT_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    let id: string | null = null
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0]
    else if (u.pathname === '/watch') id = u.searchParams.get('v')
    else {
      const m = u.pathname.match(/^\/(shorts|embed|live)\/([^/?#]+)/)
      if (m) id = m[2]
    }
    if (id && YT_ID.test(id)) {
      return {
        kind: 'youtube',
        id,
        // Miniatura pública de YouTube y reproductor sin cookies (solo se carga al pulsar)
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
        url: u.toString(),
        host,
      }
    }
    // Un enlace de YouTube que no es un vídeo (canal, lista…): se trata como enlace genérico
  }
  return { kind: 'link', url: u.toString(), host }
}

/** Texto corto de qué es el enlace (tarjetas y ayudas del formulario). */
export function linkLabel(info: VideoInfo): string {
  if (info.kind === 'youtube') return 'Vídeo de YouTube'
  if (info.kind === 'instagram') return 'Instagram'
  return `Enlace · ${info.host}`
}
