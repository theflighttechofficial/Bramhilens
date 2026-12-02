import { useCallback, useEffect, useRef, useState } from 'react'
import type { EngineState } from '../App'
import type { Polarity, ReadRequest, Reading, SavedScan, Views } from '../types'
import { canvasBlob, cropGlyph, decodeToCanvas, readCanvas, revokeViews, viewsFor, type Progress } from '../engine/client'
import { explainOffline } from '../engine/explain'
import { interpret } from '../lib/ai'
import { addCorrection, getScan, listScans, saveScan, uid } from '../lib/db'
import { isNative, takePhotoNative } from '../lib/native'
import { useAISettings } from '../lib/prefs'
import { applyCorrection, removeGlyph, toggleWordEnd } from '../lib/reading'
import { Viewer, type ViewMode } from '../components/Viewer'
import { GlyphSheet } from '../components/GlyphSheet'
import { SaveSheet, type SaveMeta } from '../components/SaveSheet'
import { GlyphsTab, MeaningTab, ReadingTab } from '../components/ResultTabs'
import { IconBack, IconBookmark, IconCamera, IconCheck, IconChisel, IconCompass, IconImage, IconPen, IconShare, IconTrophy } from '../components/icons'
import { factOfTheDay, letterOfTheDay } from '../data/facts'
import { tamilToBrahmi } from '../lib/brahmi'

export const SAMPLES = [
  { file: 'sample-1.jpg', title: 'Kaṇiy Nanti', note: 'A teacher’s name' },
  { file: 'sample-2.jpg', title: 'Merchant’s gift', note: 'vaṇikaṉ makaṉ' },
  { file: 'sample-3.jpg', title: 'Village seat', note: 'ūr atiṭṭāṉam' },
  { file: 'sample-4.jpg', title: 'Prince’s son', note: 'iḷaṅkō makaṉ' },
  { file: 'sample-5.jpg', title: 'Weathered stone', note: 'harder, chalk-filled' },
]

const STEPS: { key: Progress['stage']; label: string }[] = [
  { key: 'enhance', label: 'Clarifying the stone' },
  { key: 'segment', label: 'Finding letters' },
  { key: 'classify', label: 'Reading each letter' },
  { key: 'explain', label: 'Making sense of it' },
]
const ORDER = ['decode', 'enhance', 'segment', 'prepare', 'classify', 'explain', 'done']

type Tab = 'reading' | 'meaning' | 'glyphs'

interface Props {
  engine: EngineState
  online: boolean
  openScan: SavedScan | null
  onOpened: () => void
  onSaved: () => void
  goSettings: () => void
  goLibrary: () => void
  goWrite: () => void
  goExplore: () => void
  goLearn: () => void
  libraryKey: number
  incoming: ReadRequest | null
  onIncomingTaken: () => void
}

/** Similarity of two Tamil strings (spaces ignored), 0–1, from edit distance over code points. */
function similarity(a: string, b: string): number {
  const x = [...a.replace(/\s+/g, '')]
  const y = [...b.replace(/\s+/g, '')]
  if (!x.length && !y.length) return 1
  const d = Array.from({ length: y.length + 1 }, (_, j) => j)
  for (let i = 1; i <= x.length; i++) {
    let prev = d[0]
    d[0] = i
    for (let j = 1; j <= y.length; j++) {
      const tmp = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return 1 - d[y.length] / Math.max(x.length, y.length)
}

export function ReadView({ engine, online, openScan, onOpened, onSaved, goSettings, goLibrary, goWrite, goExplore, goLearn, libraryKey, incoming, onIncomingTaken }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [phase, setPhase] = useState<'home' | 'processing' | 'result'>('home')
  const [progress, setProgress] = useState<Progress>({ stage: 'decode', fraction: 0 })
  const [preview, setPreview] = useState<string | null>(null)
  const [reading, setReading] = useState<Reading | null>(null)
  const [views, setViews] = useState<Views | null>(null)
  const [mode, setMode] = useState<ViewMode>('enhanced')
  const [tab, setTab] = useState<Tab>('reading')
  const [selected, setSelected] = useState<[number, number] | null>(null)
  const [polarity, setPolarity] = useState<Polarity>('auto')
  const [error, setError] = useState<string | null>(null)
  const [scan, setScan] = useState<SavedScan | null>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [recent, setRecent] = useState<SavedScan[]>([])
  const [ai] = useAISettings()
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const aiAbort = useRef<AbortController | null>(null)
  const [check, setCheck] = useState<{ expected: string; label: string } | null>(null)
  const today = letterOfTheDay()
  const fact = factOfTheDay()

  const flash = useCallback((m: string) => {
    setToast(m)
    window.setTimeout(() => setToast(null), 2400)
  }, [])

  useEffect(() => {
    listScans().then((s) => setRecent(s.slice(0, 3)), () => undefined)
  }, [libraryKey])

  async function persist(next: Reading, s: SavedScan | null = scan) {
    setReading(next)
    if (s) {
      const updated = { ...s, reading: next, updatedAt: Date.now() }
      setScan(updated)
      await saveScan(updated)
      onSaved()
    }
  }

  async function runCanvas(c: HTMLCanvasElement, pol: Polarity) {
    canvasRef.current = c
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old)
      return null
    })
    canvasBlob(c, 'image/jpeg', 0.8).then((b) => setPreview(URL.createObjectURL(b)))
    setPhase('processing')
    setError(null)
    setSelected(null)
    setAiError(null)
    try {
      const { reading: r, views: v } = await readCanvas(c, pol, setProgress)
      revokeViews(views)
      setViews(v)
      setReading(r)
      setMode('enhanced')
      setTab('reading')
      setPhase('result')
      window.scrollTo({ top: 0 })
    } catch (e) {
      setError(`Could not read this photo: ${(e as Error).message}`)
      setPhase(reading ? 'result' : 'home')
    }
  }

  async function runBlob(b: Blob) {
    try {
      setCheck(null)
      setScan(null)
      setPolarity('auto')
      const c = await decodeToCanvas(b)
      await runCanvas(c, 'auto')
    } catch (e) {
      setError((e as Error).message)
      setPhase('home')
    }
  }

  async function capture() {
    if (isNative()) {
      try {
        const b = await takePhotoNative()
        if (b) runBlob(b)
      } catch {
        /* cancelled */
      }
    } else fileRef.current?.click()
  }

  async function sample(file: string) {
    try {
      const r = await fetch(`./samples/${file}`)
      if (!r.ok) throw new Error('Sample missing')
      runBlob(await r.blob())
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // Read an image carved in the Write or Explore tab
  useEffect(() => {
    if (!incoming) return
    setScan(null)
    setPolarity(incoming.polarity)
    setCheck({ expected: incoming.expected, label: incoming.label })
    runCanvas(incoming.canvas, incoming.polarity)
    onIncomingTaken()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming])

  // Open a saved scan from the library
  useEffect(() => {
    if (!openScan) return
    ;(async () => {
      setPhase('processing')
      setProgress({ stage: 'enhance', fraction: 0.2 })
      try {
        const fresh = (await getScan(openScan.id)) ?? openScan
        const c = await decodeToCanvas(fresh.image)
        canvasRef.current = c
        const v = await viewsFor(c, fresh.reading.darkStrokes ? 'dark' : 'light')
        revokeViews(views)
        setViews(v)
        setReading(fresh.reading)
        setScan(fresh)
        setPolarity(fresh.reading.polarity)
        setMode('enhanced')
        setTab('reading')
        setPhase('result')
      } catch (e) {
        setError((e as Error).message)
        setPhase('home')
      } finally {
        onOpened()
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openScan])

  async function changePolarity(p: Polarity) {
    setPolarity(p)
    if (canvasRef.current) {
      setScan(null)
      await runCanvas(canvasRef.current, p)
    }
  }

  async function pick(g: Parameters<typeof applyCorrection>[3]) {
    if (!reading || !selected || !canvasRef.current) return
    const [li, gi] = selected
    const before = reading.lines[li].glyphs[gi]
    let next = applyCorrection(reading, li, gi, g)
    next = { ...next, explanation: explainOffline(next.text.tamil, next.stats.meanConfidence) }
    setSelected(null)
    await persist(next)
    try {
      const crop = await cropGlyph(canvasRef.current, before.bbox)
      await addCorrection({ id: uid(), scanId: scan?.id ?? null, createdAt: Date.now(), label: g.label, predicted: before.predicted ?? before.label, crop })
      flash('Fixed — saved as training data')
    } catch {
      flash('Fixed')
    }
  }

  async function edit(fn: (r: Reading) => Reading) {
    if (!reading) return
    let next = fn(reading)
    next = { ...next, explanation: explainOffline(next.text.tamil, next.stats.meanConfidence) }
    setSelected(null)
    await persist(next)
  }

  async function translate() {
    if (!reading || !canvasRef.current) return
    aiAbort.current?.abort()
    const ctl = new AbortController()
    aiAbort.current = ctl
    setAiBusy(true)
    setAiError(null)
    try {
      let imageDataUrl: string | undefined
      if (ai.sendImage) {
        const c = canvasRef.current
        const s = Math.min(1, 1024 / Math.max(c.width, c.height))
        const t = document.createElement('canvas')
        t.width = Math.round(c.width * s)
        t.height = Math.round(c.height * s)
        t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height)
        imageDataUrl = t.toDataURL('image/jpeg', 0.85)
      }
      const res = await interpret(ai, {
        brahmi: reading.text.brahmi, tamil: reading.text.tamil, marked: reading.text.marked, iso: reading.text.iso,
        glossary: reading.explanation.terms.map((t) => `${t.iso} (${t.form}): ${t.meaning}`), imageDataUrl,
      }, ctl.signal)
      await persist({ ...reading, ai: res })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setAiError((e as Error).message)
    } finally {
      setAiBusy(false)
    }
  }

  async function save(meta: SaveMeta) {
    if (!reading || !canvasRef.current) return
    const c = canvasRef.current
    const image = await canvasBlob(c, 'image/jpeg', 0.9)
    const t = document.createElement('canvas')
    const s = 240 / Math.max(c.width, c.height)
    t.width = Math.round(c.width * s)
    t.height = Math.round(c.height * s)
    t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height)
    const thumb = await canvasBlob(t, 'image/jpeg', 0.8)
    const now = Date.now()
    const s2: SavedScan = scan
      ? { ...scan, ...meta, reading, updatedAt: now }
      : { id: uid(), ...meta, createdAt: now, updatedAt: now, image, thumb, reading }
    await saveScan(s2)
    setScan(s2)
    setSaving(false)
    flash('Saved to your library')
    onSaved()
  }

  async function share() {
    if (!reading) return
    const text = `${reading.text.brahmi}\n${reading.text.tamil}\n${reading.text.iso}${reading.ai?.english ? `\n\n“${reading.ai.english}”` : ''}\n\n— read with BrahmiLens`
    try {
      if (navigator.share) await navigator.share({ title: 'BrahmiLens reading', text })
      else {
        await navigator.clipboard.writeText(text)
        flash('Reading copied')
      }
    } catch {
      /* cancelled */
    }
  }

  async function copy(t: string) {
    try {
      await navigator.clipboard.writeText(t)
      flash('Copied')
    } catch {
      flash('Copy not allowed here')
    }
  }

  const sel = reading && selected ? reading.lines[selected[0]]?.glyphs[selected[1]] : null
  const stageIdx = ORDER.indexOf(progress.stage)

  return (
    <div className="read">
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) runBlob(f); e.target.value = '' }} />
      <input id="pick-photo" type="file" accept="image/*" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) runBlob(f); e.target.value = '' }} />

      {phase === 'home' && (
        <section className="home">
          <div className="hero-card">
            <img src="./samples/hero.jpg" alt="" className="hero-stone" />
            <div className="sweep" aria-hidden />
            <div className="hero-text">
              <p className="kicker">Tamil-Brahmi reader · <span className="tamil">கல்மொழி</span></p>
              <h1>Read the stones.</h1>
              <p className="hero-sub">Point your camera at an ancient Tamil carving. BrahmiLens clears the stone, finds every letter and reads it as modern Tamil — on your phone, even with no internet.</p>
            </div>
          </div>

          <div className="cta-stack">
            <button className="btn primary xl" onClick={capture} disabled={engine === 'error'}>
              <IconCamera /> Scan an inscription
            </button>
            <label htmlFor="pick-photo" className="btn ghost xl" role="button" tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && document.getElementById('pick-photo')?.click()}>
              <IconImage /> Choose a photo
            </label>
          </div>
          {error && <p className="error">{error}</p>}

          <div className="feature-row">
            <button className="feature card f-write" onClick={goWrite}>
              <span className="feature-ico"><IconPen /></span>
              <b>Write your name</b>
              <span className="muted small">English to Tamil-Brahmi, carved in stone</span>
              <span className="brahmi feature-art">{tamilToBrahmi('தமிழ்')}</span>
            </button>
            <button className="feature card f-explore" onClick={goExplore}>
              <span className="feature-ico"><IconCompass /></span>
              <b>Explore famous stones</b>
              <span className="muted small">Madurai to Egypt, 2,200 years of finds</span>
              <span className="brahmi feature-art">{tamilToBrahmi('மதிரை')}</span>
            </button>
            <button className="feature card f-quiz" onClick={goLearn}>
              <span className="feature-ico"><IconTrophy /></span>
              <b>Play the letter quiz</b>
              <span className="muted small">Learn 27 letters in minutes</span>
              <span className="brahmi feature-art">{today.glyph.brahmi}</span>
            </button>
          </div>

          <div className="daily-row">
            <section className="card daily-letter">
              <p className="kicker">Letter of the day</p>
              <div className="daily-body">
                <span className="brahmi daily-glyph">{today.glyph.brahmi}</span>
                <div>
                  <p className="daily-name"><span className="tamil">{today.glyph.tamil}</span> <i>{today.glyph.iso}</i></p>
                  <p className="muted small">as in <span className="tamil">{today.word.tamil}</span> ({today.word.en})</p>
                  <p className="brahmi daily-word">{tamilToBrahmi(today.word.tamil)}</p>
                </div>
              </div>
            </section>
            <section className="card daily-fact">
              <p className="kicker"><IconChisel size={14} /> Did you know?</p>
              <p>{fact}</p>
            </section>
          </div>

          <h2 className="section-title">Try a sample stone</h2>
          <div className="sample-row">
            {SAMPLES.map((s) => (
              <button key={s.file} className="sample" onClick={() => sample(s.file)} disabled={engine === 'error'}>
                <img src={`./samples/${s.file}`} alt="" loading="lazy" />
                <b>{s.title}</b>
                <small>{s.note}</small>
              </button>
            ))}
          </div>

          {recent.length > 0 && (
            <>
              <div className="section-head"><h2 className="section-title">Recent</h2><button className="link" onClick={goLibrary}>See all</button></div>
              <div className="recent-list">
                {recent.map((s) => <RecentItem key={s.id} s={s} onOpen={async () => {
                  setPhase('processing')
                  const c = await decodeToCanvas(s.image)
                  canvasRef.current = c
                  const v = await viewsFor(c, s.reading.darkStrokes ? 'dark' : 'light')
                  revokeViews(views)
                  setViews(v); setReading(s.reading); setScan(s); setPolarity(s.reading.polarity); setPhase('result'); setTab('reading')
                }} />)}
              </div>
            </>
          )}

          <ul className="tips">
            <li><b>Use side light.</b> Low sun or a torch held to one side makes grooves cast shadows.</li>
            <li><b>Hold square on.</b> Keep the phone parallel to the stone.</li>
            <li><b>Fill the frame.</b> One or two lines at a time read best.</li>
          </ul>
        </section>
      )}

      {phase === 'processing' && (
        <section className="processing">
          <div className="proc-photo">
            {preview ? <img src={preview} alt="" /> : <div className="proc-blank" />}
            <div className="scanline" aria-hidden />
          </div>
          <ol className="steps" aria-live="polite">
            {STEPS.map((s) => {
              const idx = ORDER.indexOf(s.key)
              const state = stageIdx > idx || progress.stage === 'done' ? 'done' : stageIdx === idx || (s.key === 'segment' && progress.stage === 'prepare') ? 'now' : ''
              return (
                <li key={s.key} className={state}>
                  <span className="step-dot">{state === 'done' ? <IconCheck size={14} /> : null}</span>{s.label}
                </li>
              )
            })}
          </ol>
          <div className="bar"><div style={{ width: `${Math.round(progress.fraction * 100)}%` }} /></div>
          <p className="muted small center">Everything runs on this device.</p>
        </section>
      )}

      {phase === 'result' && reading && views && (
        <section className="result">
          <div className="result-bar">
            <button className="btn ghost sm" onClick={() => { setPhase('home'); setScan(null); setCheck(null) }}><IconBack size={18} /> New</button>
            <label className="select">
              <span>Carving looks</span>
              <select value={polarity} onChange={(e) => changePolarity(e.target.value as Polarity)}>
                <option value="auto">auto</option>
                <option value="dark">darker</option>
                <option value="light">lighter</option>
              </select>
            </label>
            <span className="grow" />
            <button className="icon-btn" onClick={share} aria-label="Share reading"><IconShare size={19} /></button>
            {scan ? (
              <button className="btn ghost sm saved" onClick={() => setSaving(true)}><IconCheck size={16} /> Saved</button>
            ) : (
              <button className="btn primary sm" onClick={() => setSaving(true)}><IconBookmark size={16} /> Save</button>
            )}
          </div>
          {error && <p className="error">{error}</p>}
          {check && (
            <div className="card reader-check" role="status">
              <div>
                <p className="kicker">Reader check · {check.label}</p>
                <p className="small">Carved: <span className="tamil">{check.expected}</span> · Read: <span className="tamil">{reading.text.tamil || '—'}</span></p>
              </div>
              <span className={`match ${similarity(check.expected, reading.text.tamil) >= 0.8 ? 'good' : similarity(check.expected, reading.text.tamil) >= 0.5 ? 'mid' : 'low'}`}>
                {Math.round(similarity(check.expected, reading.text.tamil) * 100)}% match
              </span>
            </div>
          )}
          <div className="result-grid">
            <Viewer reading={reading} views={views} mode={mode} onMode={setMode} selected={selected} onSelect={(l, g) => setSelected([l, g])} />
            <div className="card panel">
              <div className="seg" role="tablist">
                {(['reading', 'meaning', 'glyphs'] as Tab[]).map((t) => (
                  <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
                    {t === 'reading' ? 'Reading' : t === 'meaning' ? 'Meaning' : 'Letters'}
                  </button>
                ))}
              </div>
              {tab === 'reading' && <ReadingTab reading={reading} onSelect={(l, g) => setSelected([l, g])} onCopy={copy} />}
              {tab === 'meaning' && (
                <MeaningTab reading={reading} ai={ai} online={online} busy={aiBusy} error={aiError} onInterpret={translate} goSettings={goSettings} />
              )}
              {tab === 'glyphs' && <GlyphsTab reading={reading} views={views} onSelect={(l, g) => setSelected([l, g])} />}
            </div>
          </div>
        </section>
      )}

      {sel && views && selected && (
        <GlyphSheet glyph={sel} views={views} onClose={() => setSelected(null)} onPick={pick}
          onRemove={() => edit((r) => removeGlyph(r, selected[0], selected[1]))}
          onToggleWord={() => edit((r) => toggleWordEnd(r, selected[0], selected[1]))} />
      )}
      {saving && (
        <SaveSheet initial={scan ?? undefined} onCancel={() => setSaving(false)} onSave={save} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function RecentItem({ s, onOpen }: { s: SavedScan; onOpen: () => void }) {
  const [url, setUrl] = useState<string>('')
  useEffect(() => {
    const u = URL.createObjectURL(s.thumb)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [s.thumb])
  return (
    <button className="recent" onClick={onOpen}>
      {url && <img src={url} alt="" />}
      <div>
        <b>{s.title || 'Untitled stone'}</b>
        <span className="tamil">{s.reading.text.tamil.replace(/\n/g, ' · ') || '—'}</span>
        <small className="muted">{s.place || new Date(s.createdAt).toLocaleDateString()}</small>
      </div>
    </button>
  )
}
