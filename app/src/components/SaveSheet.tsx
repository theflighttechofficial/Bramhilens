import { useEffect, useState } from 'react'
import { currentPosition } from '../lib/native'
import { IconClose, IconPin } from './icons'

export interface SaveMeta {
  title: string
  place: string
  notes: string
  lat: number | null
  lon: number | null
}

interface Props {
  initial?: Partial<SaveMeta>
  onCancel: () => void
  onSave: (m: SaveMeta) => Promise<void>
}

export function SaveSheet({ initial, onCancel, onSave }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [place, setPlace] = useState(initial?.place ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [pos, setPos] = useState<{ lat: number; lon: number } | null>(
    initial?.lat != null && initial?.lon != null ? { lat: initial.lat, lon: initial.lon } : null,
  )
  const [locating, setLocating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])

  async function locate() {
    setLocating(true)
    setErr(null)
    const p = await currentPosition()
    setLocating(false)
    if (p) setPos(p)
    else setErr('Location unavailable. Allow location access, or just type the place name.')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await onSave({ title: title.trim(), place: place.trim(), notes: notes.trim(), lat: pos?.lat ?? null, lon: pos?.lon ?? null })
    } catch (ex) {
      setErr((ex as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form className="sheet form" onClick={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-label="Save to library">
        <div className="sheet-grab" />
        <button type="button" className="icon-btn close" onClick={onCancel} aria-label="Close"><IconClose size={18} /></button>
        <h3>Save to your library</h3>
        <p className="muted small">Stored on this device only. Saved scans appear in Library and on the map.</p>
        <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mangulam cave, bed 3" autoFocus /></label>
        <label>Place<input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Village, district" /></label>
        <div className="loc">
          <button type="button" className="btn ghost sm" onClick={locate} disabled={locating}>
            <IconPin size={16} /> {locating ? 'Locating…' : pos ? 'Update location' : 'Add my location'}
          </button>
          {pos && <span className="muted small mono">{pos.lat.toFixed(5)}, {pos.lon.toFixed(5)}</span>}
        </div>
        <label>Notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Light, surface, anything worth remembering" /></label>
        {err && <p className="error">{err}</p>}
        <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
    </div>
  )
}
