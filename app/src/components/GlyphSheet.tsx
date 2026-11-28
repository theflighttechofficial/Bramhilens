import { useEffect, useMemo, useState } from 'react'
import type { Glyph, Views } from '../types'
import { CONSONANTS, GLYPHS, type GlyphInfo } from '../lib/brahmi'
import { confidenceTone } from '../lib/reading'
import { GlyphCrop } from './GlyphCrop'
import { IconClose, IconTrash } from './icons'

interface Props {
  glyph: Glyph
  views: Views
  onClose: () => void
  onPick: (g: Pick<GlyphInfo, 'label' | 'brahmi' | 'tamil' | 'iso'>) => void
  onRemove: () => void
  onToggleWord: () => void
}

export function GlyphSheet({ glyph, views, onClose, onPick, onRemove, onToggleWord }: Props) {
  const [browse, setBrowse] = useState(false)
  const first = glyph.label.split(':')[0]
  const [cons, setCons] = useState<string | null>(first === 'V' ? null : first)
  const pct = Math.round(glyph.confidence * 100)
  const forms = useMemo(() => GLYPHS.filter((g) => (cons ? g.consonant === cons : g.consonant === null)), [cons])
  const tone = glyph.corrected ? 'fixed' : confidenceTone(glyph.confidence)

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <aside className="sheet" onClick={(e) => e.stopPropagation()} aria-label="Check this letter" role="dialog">
        <div className="sheet-grab" />
        <button className="icon-btn close" onClick={onClose} aria-label="Close"><IconClose size={18} /></button>
        <div className="glyph-hero">
          <GlyphCrop views={views} bbox={glyph.bbox} size={96} />
          <div className="glyph-read">
            <span className="brahmi glyph-big">{glyph.brahmi}</span>
            <div>
              <div className="tamil glyph-ta">{glyph.tamil}</div>
              <div className="iso">{glyph.iso}</div>
            </div>
          </div>
        </div>
        <div className="meter"><div className={tone} style={{ width: `${pct}%` }} /></div>
        <p className="muted small">
          {glyph.corrected ? 'You corrected this letter.' : glyph.hidden
            ? `Only ${pct}% sure — probably a stain, pit or crack, so it is left out of the text. Pick a letter below to keep it.`
            : `The reader is ${pct}% sure.`}
        </p>

        {!browse && glyph.alternatives.length > 0 && (
          <>
            <h4>Could also be</h4>
            <div className="alt-grid">
              {glyph.alternatives.map((a) => (
                <button key={a.label} className="alt" onClick={() => onPick(a)}>
                  <span className="brahmi">{a.brahmi}</span>
                  <span className="tamil">{a.tamil}</span>
                  <small>{Math.round(a.confidence * 100)}%</small>
                </button>
              ))}
            </div>
          </>
        )}

        <button className="link" onClick={() => setBrowse((b) => !b)}>
          {browse ? '← Back to suggestions' : 'None of these? Pick from the full chart'}
        </button>

        {browse && (
          <div className="picker">
            <div className="cons-row">
              <button className={cons === null ? 'on' : ''} onClick={() => setCons(null)}>
                <span className="brahmi">𑀅</span><span className="tamil">உயிர்</span>
              </button>
              {CONSONANTS.map(([k, ta, cp]) => (
                <button key={k} className={cons === k ? 'on' : ''} onClick={() => setCons(k)}>
                  <span className="brahmi">{String.fromCodePoint(cp)}</span>
                  <span className="tamil">{ta}</span>
                </button>
              ))}
            </div>
            <div className="alt-grid">
              {forms.map((g) => (
                <button key={g.label} className="alt" onClick={() => onPick(g)}>
                  <span className="brahmi">{g.brahmi}</span>
                  <span className="tamil">{g.tamil}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="sheet-actions">
          {glyph.hidden
            ? <button className="btn ghost sm" onClick={() => onPick(glyph)}>Keep as {glyph.tamil}</button>
            : <button className="btn ghost sm" onClick={onToggleWord}>{glyph.wordEnd ? 'Join with next word' : 'Word ends here'}</button>}
          <button className="btn ghost sm danger" onClick={onRemove}><IconTrash size={16} /> Not a letter</button>
        </div>
      </aside>
    </div>
  )
}
