import { describe, expect, it } from 'vitest'
import { linkLabel, parseLink } from './video'

describe('parseLink', () => {
  it('reconoce los formatos de YouTube', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ&t=30s',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
    ]) {
      const v = parseLink(url)
      expect(v?.kind, url).toBe('youtube')
      if (v?.kind === 'youtube') {
        expect(v.id).toBe('dQw4w9WgXcQ')
        expect(v.thumbnail).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
        expect(v.embed).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ')
      }
    }
  })
  it('reconoce Instagram', () => {
    expect(parseLink('https://www.instagram.com/reel/C1234abcd/')?.kind).toBe('instagram')
  })
  it('acepta cualquier otro enlace https como enlace genérico, con su dominio', () => {
    const gemini = parseLink('https://share.gemini.google/0O6OVHbxlzEx')
    expect(gemini).toMatchObject({ kind: 'link', host: 'share.gemini.google' })
    expect(linkLabel(gemini!)).toBe('Enlace · share.gemini.google')
    expect(parseLink('https://vimeo.com/123')).toMatchObject({ kind: 'link', host: 'vimeo.com' })
    // Un enlace de YouTube que no es un vídeo concreto
    expect(parseLink('https://youtube.com/watch')).toMatchObject({ kind: 'link', host: 'youtube.com' })
  })
  it('no confunde un dominio ajeno que menciona YouTube', () => {
    expect(parseLink('https://evil.com/youtube.com/watch?v=dQw4w9WgXcQ')).toMatchObject({ kind: 'link', host: 'evil.com' })
  })
  it('rechaza enlaces no seguros o mal formados', () => {
    for (const bad of ['http://youtube.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'data:text/html,hola', 'https://sin-punto', 'https://con espacio.com', '', `https://a.com/${'x'.repeat(500)}`]) {
      expect(parseLink(bad), bad).toBeNull()
    }
  })
})
