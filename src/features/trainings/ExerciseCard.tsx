import { useState } from 'react'
import { EXERCISE_TAG_LABELS } from '../../lib/format'
import { linkLabel, parseLink } from '../../lib/video'

type ExerciseLike = { title: string; url?: string | null; description?: string | null; tags?: string[] | null; default_minutes?: number | null }

/** Miniatura del ejercicio: vídeo de YouTube, icono de Instagram, 🔗 para otros enlaces o 📝 para texto. */
export function ExerciseThumb({ url, size = 'md' }: { url?: string | null; size?: 'sm' | 'md' }) {
  const video = parseLink(url)
  if (video?.kind === 'youtube') {
    return (
      <span className={`ex-thumb ex-thumb-${size}`}>
        <img src={video.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" />
        <span className="ex-play" aria-hidden="true">
          ▶
        </span>
      </span>
    )
  }
  return (
    <span className={`ex-thumb ex-thumb-${size} ex-thumb-icon`} aria-hidden="true">
      {video?.kind === 'instagram' ? '📸' : video?.kind === 'link' ? '🔗' : '📝'}
    </span>
  )
}

export function TagChips({ tags }: { tags?: string[] | null }) {
  if (!tags?.length) return null
  return (
    <span className="row-tight">
      {tags.map((t) => (
        <span key={t} className={`tag tag-${t}`}>
          {EXERCISE_TAG_LABELS[t]?.icon} {EXERCISE_TAG_LABELS[t]?.label ?? t}
        </span>
      ))}
    </span>
  )
}

/** Tarjeta de ejercicio para la biblioteca y el desplegable. */
export function ExerciseCard({ exercise, onClick, selected }: { exercise: ExerciseLike; onClick?: () => void; selected?: boolean }) {
  const video = parseLink(exercise.url)
  return (
    <button type="button" className={`card ex-card${selected ? ' ex-card-on' : ''}`} onClick={onClick}>
      <ExerciseThumb url={exercise.url} />
      <span className="ex-card-body">
        <strong className="ex-card-title">{exercise.title}</strong>
        <span className="muted small">
          {video ? linkLabel(video) : 'Explicación escrita'}
          {exercise.default_minutes ? ` · ${exercise.default_minutes} min` : ''}
        </span>
        <TagChips tags={exercise.tags} />
      </span>
    </button>
  )
}

/** Vídeo de YouTube incrustado bajo demanda (no carga nada de YouTube hasta pulsar). */
export function VideoPreview({ url }: { url?: string | null }) {
  const video = parseLink(url)
  const [playing, setPlaying] = useState(false)
  if (!video) return null
  if (video.kind === 'instagram') {
    return (
      <a href={video.url} target="_blank" rel="noopener noreferrer" className="btn btn-small">
        📸 Abrir en Instagram
      </a>
    )
  }
  // Enlace genérico (p. ej. Gemini): no se incrustan páginas ajenas; se abre en una pestaña nueva
  if (video.kind === 'link') {
    return (
      <a href={video.url} target="_blank" rel="noopener noreferrer" className="btn btn-small link-out">
        🔗 Abrir en {video.host} <span aria-hidden="true">↗</span>
      </a>
    )
  }
  if (playing) {
    return (
      <div className="video-frame">
        <iframe
          src={video.embed}
          title="Vídeo del ejercicio"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    )
  }
  return (
    <button type="button" className="video-poster" onClick={() => setPlaying(true)} aria-label="Reproducir vídeo">
      <img src={video.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" />
      <span className="ex-play ex-play-lg" aria-hidden="true">
        ▶
      </span>
    </button>
  )
}
