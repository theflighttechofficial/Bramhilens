import { useState } from 'react'
import type { AISettings } from '../lib/ai'
import { PRESETS, aiReady } from '../lib/ai'
import { confidenceTone } from '../lib/reading'
import type { Reading, Views } from '../types'
import { GlyphCrop } from './GlyphCrop'
import { IconCopy, IconSparkle } from './icons'

const CAT: Record<string, string> = {
  donation: 'gift', place: 'place', kinship: 'family', title: 'title', occupation: 'trade', polity: 'ruler', verb: 'action',
}

export function ReadingTab({ reading, onSelect, onCopy }: { reading: Reading; onSelect: (l: number, g: number) => void; onCopy: (t: string) => void }) {
  const { text, stats } = reading
  return (
    <div className="tab-body">
      <div className="stat-row">
        <span className="stat"><b>{stats.glyphs}</b> letters</span>
        <span className="stat"><b>{Math.round(stats.meanConfidence * 100)}%</b> avg. sure</span>
        <span className={`stat${stats.uncertain ? ' warn' : ''}`}><b>{stats.uncertain}</b> unsure</span>
        {stats.hidden > 0 && <span className="stat"><b>{stats.hidden}</b> faint marks hidden</span>}
        <span className="stat"><b>{(stats.ms / 1000).toFixed(1)}s</b> on device</span>
      </div>

      {stats.glyphs === 0 && (
        <div className="notice">No letters found. Try “Carving looks: lighter / darker”, move closer, or use side light.</div>
      )}
      {stats.hidden > 0 && stats.hidden >= stats.glyphs && (
        <div className="notice">This photo looks noisy — {stats.hidden} faint marks were left out. Try side light, a closer crop, or switch “Carving looks”.</div>
      )}

      <div className="script-row">
        <div className="row-head"><span className="row-label">Tamil-Brahmi</span>
          <button className="icon-btn sm" onClick={() => onCopy(text.brahmi)} aria-label="Copy Tamil-Brahmi"><IconCopy size={16} /></button></div>
        <p className="brahmi script-brahmi">{text.brahmi || '—'}</p>
      </div>

      <div className="script-row">
        <div className="row-head"><span className="row-label">Modern Tamil</span>
          <button className="icon-btn sm" onClick={() => onCopy(text.tamil)} aria-label="Copy Tamil"><IconCopy size={16} /></button></div>
        <div className="tamil script-tamil">
          {reading.lines.map((line, li) => (
            <div key={li}>
              {line.glyphs.map((g, gi) => g.hidden ? (g.wordEnd ? <span key={gi} className="space"> </span> : null) : (
                <span key={gi}>
                  <button className={`g ${g.corrected ? 'fixed' : confidenceTone(g.confidence)}`} onClick={() => onSelect(li, gi)}
                    title={`${g.iso} · ${Math.round(g.confidence * 100)}%`}>{g.tamil}</button>
                  {g.wordEnd && <span className="space"> </span>}
                </span>
              ))}
            </div>
          ))}
          {reading.lines.length === 0 && '—'}
        </div>
      </div>

      <div className="script-row">
        <div className="row-head"><span className="row-label">Romanized · ISO 15919</span>
          <button className="icon-btn sm" onClick={() => onCopy(text.iso)} aria-label="Copy romanization"><IconCopy size={16} /></button></div>
        <p className="iso script-iso">{text.iso || '—'}</p>
      </div>
    </div>
  )
}

interface MeaningProps {
  reading: Reading
  ai: AISettings
  online: boolean
  busy: boolean
  error: string | null
  onInterpret: () => void
  goSettings: () => void
}

export function MeaningTab({ reading, ai, online, busy, error, onInterpret, goSettings }: MeaningProps) {
  const ex = reading.explanation
  const ready = aiReady(ai)
  return (
    <div className="tab-body">
      <section className="meaning-card">
        <header><h3>On-device reading</h3><span className="pill ok sm">offline</span></header>
        <p>{ex.summary}</p>
        {ex.words.length > 0 && (
          <div className="word-row">
            {ex.words.map((w, i) => (
              <div key={i} className={`word${w.gloss ? ' known' : ''}`}>
                <span className="tamil">{w.tamil}</span>
                <small className="iso">{w.iso}</small>
                <span className="gloss">{w.gloss ?? 'name or unknown'}</span>
                {w.category && <span className="chip-mini">{CAT[w.category] ?? w.category}</span>}
              </div>
            ))}
          </div>
        )}
        {ex.terms.length > 0 && <p className="muted small">Word-by-word: {ex.rough}</p>}
      </section>

      <section className="meaning-card ai">
        <header>
          <h3><IconSparkle size={18} /> AI translation</h3>
          <span className="pill sm">{ready ? `${PRESETS[ai.provider].label} · ${ai.model}` : 'needs API key'}</span>
        </header>
        {reading.ai ? (
          <div className="ai-result">
            {reading.ai.english && <p className="ai-en">“{reading.ai.english}”</p>}
            {reading.ai.tamil && <p className="tamil ai-ta">{reading.ai.tamil}</p>}
            {reading.ai.explanation && <p>{reading.ai.explanation}</p>}
            {reading.ai.uncertain && <p className="muted small"><b>Uncertain:</b> {reading.ai.uncertain}</p>}
            <p className="muted small">Interpretation by {reading.ai.model}. Verify with an epigraphist before citing.</p>
          </div>
        ) : (
          <p className="muted">
            {ready
              ? 'Get a natural English and modern Tamil translation with an explanation of what the record is.'
              : 'Add your own API key (Claude, OpenAI, Gemini, OpenRouter or a local model) to get full translations. Everything else works without it.'}
          </p>
        )}
        {error && <p className="error">{error}</p>}
        <div className="row-actions">
          {ready ? (
            <button className="btn primary" onClick={onInterpret} disabled={busy || !online || reading.stats.glyphs === 0}>
              {busy ? 'Translating…' : reading.ai ? 'Translate again' : 'Translate with AI'}
            </button>
          ) : (
            <button className="btn primary" onClick={goSettings}>Add API key</button>
          )}
          {ready && !online && <span className="muted small">Needs internet</span>}
        </div>
      </section>
      <p className="caveat">Machine reading. Check unsure letters and verify with an epigraphist before citing.</p>
    </div>
  )
}

export function GlyphsTab({ reading, views, onSelect }: { reading: Reading; views: Views; onSelect: (l: number, g: number) => void }) {
  const [onlyUnsure, setOnlyUnsure] = useState(false)
  return (
    <div className="tab-body">
      <label className="toggle-row"><input type="checkbox" checked={onlyUnsure} onChange={(e) => setOnlyUnsure(e.target.checked)} /> Show only unsure letters</label>
      {reading.lines.map((line, li) => (
        <div key={li} className="glyph-line">
          <span className="row-label">Line {li + 1}</span>
          <div className="glyph-grid">
            {line.glyphs.map((g, gi) =>
              onlyUnsure && !g.uncertain ? null : (
                <button key={gi} className={`glyph-tile ${g.corrected ? 'fixed' : g.hidden ? 'noise' : confidenceTone(g.confidence)}`} onClick={() => onSelect(li, gi)}>
                  <GlyphCrop views={views} bbox={g.bbox} size={64} />
                  <span className="brahmi">{g.brahmi}</span>
                  <span className="tamil">{g.tamil}</span>
                  <small>{Math.round(g.confidence * 100)}%</small>
                </button>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
