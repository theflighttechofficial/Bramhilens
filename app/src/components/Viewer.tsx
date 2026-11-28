import { useState } from 'react'
import type { Reading, Views } from '../types'
import { confidenceTone } from '../lib/reading'
import { IconZoom } from './icons'

export type ViewMode = 'original' | 'enhanced' | 'relief' | 'binary'

const MODES: { key: ViewMode; label: string; hint: string }[] = [
  { key: 'original', label: 'Photo', hint: 'Your photo' },
  { key: 'enhanced', label: 'Clarified', hint: 'Shadows flattened, contrast raised' },
  { key: 'relief', label: 'Relief', hint: 'Virtual raking light brings out carved edges' },
  { key: 'binary', label: 'Strokes', hint: 'What the reader treats as carving' },
]

interface Props {
  reading: Reading
  views: Views
  mode: ViewMode
  onMode: (m: ViewMode) => void
  selected: [number, number] | null
  onSelect: (line: number, glyph: number) => void
}

export function Viewer({ reading, views, mode, onMode, selected, onSelect }: Props) {
  const [w, h] = reading.size
  const [zoom, setZoom] = useState(false)
  const [boxes, setBoxes] = useState(true)
  return (
    <section className="viewer card">
      <div className="viewer-bar">
        <div className="chips" role="tablist" aria-label="Image view">
          {MODES.map((m) => (
            <button key={m.key} role="tab" aria-selected={mode === m.key} title={m.hint}
              className={`chip${mode === m.key ? ' on' : ''}`} onClick={() => onMode(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="viewer-tools">
          <button className={`icon-btn${boxes ? ' on' : ''}`} onClick={() => setBoxes((b) => !b)} title="Show letter boxes" aria-pressed={boxes}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" strokeDasharray="2 2" /></svg>
          </button>
          <button className={`icon-btn${zoom ? ' on' : ''}`} onClick={() => setZoom((z) => !z)} title="Zoom" aria-pressed={zoom}>
            <IconZoom size={18} />
          </button>
        </div>
      </div>
      <div className={`stage-scroll${zoom ? ' zoomed' : ''}`}>
        <div className="stage" style={{ aspectRatio: `${w} / ${h}` }}>
          <img src={views[mode]} alt="Inscription" draggable={false} />
          {boxes && (
            <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="overlay">
              {reading.lines.map((line, li) =>
                line.glyphs.map((g, gi) => {
                  const [x, y, bw, bh] = g.bbox
                  const tone = g.corrected ? 'fixed' : g.hidden ? 'noise' : confidenceTone(g.confidence)
                  const sel = selected?.[0] === li && selected?.[1] === gi
                  return (
                    <g key={`${li}-${gi}`} className={`box ${tone}${sel ? ' sel' : ''}`} onClick={() => onSelect(li, gi)}
                      role="button" tabIndex={0} aria-label={`Letter ${g.tamil}, ${Math.round(g.confidence * 100)} percent sure`}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(li, gi)}>
                      <rect x={x} y={y} width={bw} height={bh} rx={Math.min(bw, bh) * 0.1} />
                      <text x={x + bw / 2} y={y - Math.max(5, bh * 0.08)} fontSize={Math.max(14, bh * 0.34)}>{g.tamil}</text>
                    </g>
                  )
                }),
              )}
            </svg>
          )}
        </div>
      </div>
      <p className="legend">
        <span><i className="dot high" />sure</span><span><i className="dot mid" />likely</span>
        <span><i className="dot low" />unsure</span><span><i className="dot fixed" />fixed by you</span>
        {reading.stats.hidden > 0 && <span><i className="dot noise" />faint mark (not counted)</span>}
        <span className="muted">Tap a box to check it</span>
      </p>
    </section>
  )
}
