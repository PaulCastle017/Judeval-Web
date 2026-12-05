import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { toMessage } from '../../lib/errors'
import { staffName, unwrap, unwrapMaybe, useStaff } from '../../lib/queries'
import { formatDate } from '../../lib/format'
import { DNI_FILE_TYPES, dniError, dniFileError, dniFileExtension, maskDni, normalizeDni } from '../../lib/dni'
import { ConfirmButton, ErrorMessage, Field, Spinner, SuccessMessage } from '../../components/ui'
import type { Tables } from '../../types/database'

type Doc = Tables<'player_documents'>
const BUCKET = 'dni'
const SIGNED_URL_SECONDS = 60

function SensitiveNotice() {
  return (
    <p className="alert alert-warn sensitive-note" role="note">
      🔒 <span>
        <strong>Dato sensible de un menor.</strong> Solo para gestiones de la escuela (federación, seguros). No lo compartas ni lo guardes en
        dispositivos personales.
      </span>
    </p>
  )
}

/**
 * Ficha · «🪪 Documento de identidad»: DNI/NIE opcional (texto) e imagen opcional en un bucket
 * PRIVADO de Storage (se ve con enlaces temporales de 60 s). Todo el staff lo ve y lo edita;
 * para guardar un dato nuevo hace falta marcar la autorización de la familia/tutor.
 */
export function PlayerDocument({ playerId, playerLabel }: { playerId: string; playerLabel: string }) {
  const queryClient = useQueryClient()
  const staff = useStaff()
  const [editing, setEditing] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const doc = useQuery({
    queryKey: ['player-documents', playerId],
    queryFn: async () => unwrapMaybe(await supabase.from('player_documents').select('*').eq('player_id', playerId).maybeSingle()),
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['player-documents', playerId] })

  const viewImage = useMutation({
    mutationFn: async (path: string) => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
      if (error) throw error
      return { url: data.signedUrl, pdf: path.endsWith('.pdf') }
    },
    onSuccess: ({ url, pdf }) => {
      if (pdf) window.open(url, '_blank', 'noopener,noreferrer')
      else setImageUrl(url)
    },
  })

  // Quitar solo la imagen (si no queda DNI, se borra todo el registro y su autorización)
  const removeImage = useMutation({
    mutationFn: async (d: Doc) => {
      const { error } = await supabase.storage.from(BUCKET).remove([d.dni_image_path!])
      if (error) throw error
      if (d.dni) unwrap(await supabase.from('player_documents').update({ dni_image_path: null }).eq('player_id', playerId).select('player_id'))
      else unwrap(await supabase.from('player_documents').delete().eq('player_id', playerId).select('player_id'))
    },
    onSuccess: async () => {
      setImageUrl(null)
      setRevealed(false) // tras cualquier cambio, el DNI vuelve a ocultarse
      setMessage('Imagen borrada.')
      await refresh()
    },
  })

  // Borrar todo: primero el archivo (borrar la fila no lo borra del almacenamiento) y después el registro
  const removeAll = useMutation({
    mutationFn: async (d: Doc) => {
      if (d.dni_image_path) {
        const { error } = await supabase.storage.from(BUCKET).remove([d.dni_image_path])
        if (error) throw error
      }
      unwrap(await supabase.from('player_documents').delete().eq('player_id', playerId).select('player_id'))
    },
    onSuccess: async () => {
      setImageUrl(null)
      setRevealed(false)
      setMessage('DNI borrado.')
      await refresh()
    },
  })

  const d = doc.data ?? null

  return (
    <section className="card stack-sm dni-card">
      <div className="card-head">
        <h2>🪪 Documento de identidad</h2>
        {!editing && (
          <button type="button" className="btn btn-small" onClick={() => (setEditing(true), setMessage(null))}>
            {d ? 'Editar' : 'Añadir DNI'}
          </button>
        )}
      </div>
      <SensitiveNotice />
      {doc.isPending && <Spinner />}
      {doc.isError && <ErrorMessage error={doc.error} onRetry={doc.refetch} />}
      {message && !editing && <SuccessMessage>{message}</SuccessMessage>}

      {editing ? (
        <DocumentForm
          playerId={playerId}
          doc={d}
          onDone={async (saved) => {
            setEditing(false)
            setImageUrl(null)
            setRevealed(false)
            if (saved) {
              setMessage('DNI guardado.')
              await refresh()
            }
          }}
        />
      ) : (
        doc.isSuccess &&
        (!d ? (
          <p className="muted">No registrado.</p>
        ) : (
          <div className="stack-sm">
            {d.dni && (
              <p className="row">
                <span>
                  DNI/NIE: <strong className="dni-value">{revealed ? d.dni : maskDni(d.dni)}</strong>
                </span>
                <button type="button" className="btn btn-ghost btn-small" onClick={() => setRevealed((v) => !v)}>
                  {revealed ? 'Ocultar' : 'Mostrar'}
                </button>
              </p>
            )}
            {d.dni_image_path ? (
              <div className="row">
                <button type="button" className="btn btn-small" disabled={viewImage.isPending} onClick={() => viewImage.mutate(d.dni_image_path!)}>
                  {d.dni_image_path.endsWith('.pdf') ? '📄 Abrir PDF' : '🖼️ Ver imagen'}
                </button>
                {imageUrl && (
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => setImageUrl(null)}>
                    Ocultar imagen
                  </button>
                )}
              </div>
            ) : (
              <p className="muted small">Sin imagen del documento.</p>
            )}
            {imageUrl && <img className="dni-image" src={imageUrl} alt={`Documento de identidad de ${playerLabel}`} />}
            <p className="muted small">
              Autorizado por la familia/tutor · registrado por {staffName(staff.data, d.consent_by)} el {formatDate(d.consent_at)}
            </p>
            {(viewImage.isError || removeImage.isError || removeAll.isError) && (
              <ErrorMessage message={toMessage(viewImage.error ?? removeImage.error ?? removeAll.error)} />
            )}
            <div className="row">
              {d.dni_image_path && (
                <ConfirmButton confirmText="Sí, borrar la imagen" onConfirm={() => removeImage.mutate(d)} disabled={removeImage.isPending}>
                  Quitar imagen
                </ConfirmButton>
              )}
              <ConfirmButton confirmText="Sí, borrar DNI e imagen" onConfirm={() => removeAll.mutate(d)} disabled={removeAll.isPending}>
                Borrar DNI
              </ConfirmButton>
            </div>
          </div>
        ))
      )}
    </section>
  )
}

function DocumentForm({ playerId, doc, onDone }: { playerId: string; doc: Doc | null; onDone: (saved: boolean) => void }) {
  const [dni, setDni] = useState(doc?.dni ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const save = useMutation({
    mutationFn: async () => {
      let newPath: string | null = null
      if (file) {
        newPath = `${playerId}/${crypto.randomUUID()}.${dniFileExtension(file.type)}`
        const { error } = await supabase.storage.from(BUCKET).upload(newPath, file, { contentType: file.type, upsert: false })
        if (error) throw error
      }
      const { error } = await supabase.from('player_documents').upsert(
        { player_id: playerId, dni: dni.trim() ? normalizeDni(dni) : null, dni_image_path: newPath ?? doc?.dni_image_path ?? null, consent: true },
        { onConflict: 'player_id' },
      )
      if (error) {
        // No dejar archivos huérfanos si el registro no se ha podido guardar
        if (newPath) await supabase.storage.from(BUCKET).remove([newPath])
        throw error
      }
      // Imagen sustituida: se borra la anterior
      if (newPath && doc?.dni_image_path) await supabase.storage.from(BUCKET).remove([doc.dni_image_path])
    },
    onSuccess: () => onDone(true),
  })

  function onFile(f: File | null) {
    setErrors((e) => ({ ...e, file: '' }))
    if (preview) URL.revokeObjectURL(preview)
    setPreview(null)
    setFile(null)
    if (!f) return
    const error = dniFileError(f)
    if (error) return setErrors((e) => ({ ...e, file: error }))
    setFile(f)
    if (f.type.startsWith('image/')) setPreview(URL.createObjectURL(f))
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (dni.trim()) {
      const error = dniError(dni)
      if (error) next.dni = error
    }
    if (!dni.trim() && !file && !doc?.dni_image_path) next.dni = 'Escribe el DNI/NIE o adjunta la imagen del documento'
    if (!consent) next.consent = 'Hace falta la autorización de la familia/tutor para guardar este dato'
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    save.mutate()
  }

  return (
    <form className="stack-sm" onSubmit={onSubmit} noValidate>
      <Field label="DNI / NIE (opcional)" error={errors.dni} hint="Sin espacios ni guiones; se comprueba la letra.">
        <input
          value={dni}
          maxLength={12}
          autoComplete="off"
          inputMode="text"
          placeholder="12345678Z"
          onChange={(e) => {
            setErrors((x) => ({ ...x, dni: '' }))
            setDni(e.target.value)
          }}
        />
      </Field>
      <Field
        label={doc?.dni_image_path ? 'Sustituir la imagen del documento (opcional)' : 'Imagen del documento (opcional)'}
        error={errors.file}
        hint="Foto (JPG, PNG o WebP) o PDF, hasta 5 MB."
      >
        <input type="file" accept={DNI_FILE_TYPES.join(',')} onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      </Field>
      {preview && <img className="dni-image" src={preview} alt="Vista previa de la imagen" />}
      <label className="checkbox">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setErrors((x) => ({ ...x, consent: '' }))
            setConsent(e.target.checked)
          }}
        />
        La familia/tutor ha autorizado guardar este dato
      </label>
      {errors.consent && (
        <span className="field-error" role="alert">
          {errors.consent}
        </span>
      )}
      {save.isError && <ErrorMessage message={toMessage(save.error)} />}
      <div className="row">
        <button className="btn btn-primary" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar DNI'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => onDone(false)} disabled={save.isPending}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
