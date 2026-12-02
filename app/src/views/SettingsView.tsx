import { RELEASES, SOURCE_URL } from '../config'
import { useEffect, useState } from 'react'
import type { EngineState } from '../App'
import { PRESETS, aiReady, interpret, type Provider } from '../lib/ai'
import { clearAll, listCorrections, listScans, requestPersistence, storageUsage } from '../lib/db'
import { isIOS, isStandalone, loadScanMode, loadStrict, saveScanMode, saveStrict, useAISettings, type ScanMode, type Theme } from '../lib/prefs'
import { download, makeZip } from '../lib/zip'
import { InstallHelp } from '../components/InstallHelp'
import { IconDownload, IconSparkle, IconTrash } from '../components/icons'

interface Props {
  theme: Theme
  onTheme: (t: Theme) => void
  engine: EngineState
  online: boolean
  onDataChanged: () => void
}

const fmt = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`)

export function SettingsView({ theme, onTheme, engine, online, onDataChanged }: Props) {
  const [ai, setAI] = useAISettings()
  const [showKey, setShowKey] = useState(false)
  const [scanMode, setScanMode] = useState<ScanMode>(loadScanMode)
  const [strict, setStrict] = useState(loadStrict)
  const [test, setTest] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [offlineReady, setOfflineReady] = useState<boolean | null>(null)
  const [counts, setCounts] = useState({ scans: 0, corrections: 0 })
  const [persisted, setPersisted] = useState<boolean | null>(null)

  useEffect(() => {
    storageUsage().then(setUsage)
    Promise.all([listScans(), listCorrections()]).then(([s, c]) => setCounts({ scans: s.length, corrections: c.length }))
    navigator.storage?.persisted?.().then(setPersisted, () => undefined)
    ;(async () => {
      try {
        if (!('caches' in window)) return setOfflineReady(false)
        const keys = await caches.keys()
        for (const k of keys) {
          const c = await caches.open(k)
          if (await c.match(new URL('model/glyphnet.bin', document.baseURI).href, { ignoreSearch: true })) return setOfflineReady(true)
        }
        setOfflineReady(false)
      } catch {
        setOfflineReady(false)
      }
    })()
  }, [])

  function setProvider(p: Provider) {
    setAI({ ...ai, provider: p, model: PRESETS[p].model, baseUrl: PRESETS[p].baseUrl })
    setTest(null)
  }

  async function runTest() {
    setTesting(true)
    setTest(null)
    try {
      const r = await interpret(ai, { brahmi: '𑀓𑀡𑀺𑀬𑁆 𑀦𑀦𑁆𑀢𑀺', tamil: 'கணிய் நந்தி', marked: 'கணிய் நந்தி', iso: 'kaṇiy nanti', glossary: ['kaṇiy: learned ascetic (title)'] })
      setTest(`✓ Works. Sample answer: “${r.english.slice(0, 140)}”`)
    } catch (e) {
      setTest(`✗ ${(e as Error).message}`)
    } finally {
      setTesting(false)
    }
  }

  async function exportCorrections() {
    const corr = await listCorrections()
    const zip = await makeZip([
      { name: 'labels.csv', data: ['file,label,predicted,scan_id', ...corr.map((c) => `crops/${c.id}.png,${c.label},${c.predicted},${c.scanId ?? ''}`)].join('\n') + '\n' },
      ...corr.map((c) => ({ name: `crops/${c.id}.png`, data: c.crop })),
    ])
    download(zip, 'kalmozhi-corrections.zip')
  }

  async function wipe() {
    if (!confirm('Delete every saved stone and correction on this device? This cannot be undone.')) return
    await clearAll()
    setCounts({ scans: 0, corrections: 0 })
    storageUsage().then(setUsage)
    onDataChanged()
  }

  const preset = PRESETS[ai.provider]

  return (
    <div className="settings">
      <header className="page-head"><div><h2>Settings</h2><p className="muted">Reading, the library and learning work fully offline. AI translation is optional.</p></div></header>

      <section className="card set">
        <h3><IconSparkle size={18} /> AI translation <span className="pill sm">{aiReady(ai) ? 'on' : 'off'}</span></h3>
        <p className="muted small">Use your own key. Requests go straight from this device to the provider. The key is stored only on this device.</p>
        <label>Provider
          <select value={ai.provider} onChange={(e) => setProvider(e.target.value as Provider)}>
            {(Object.keys(PRESETS) as Provider[]).map((p) => <option key={p} value={p}>{PRESETS[p].label}</option>)}
          </select>
        </label>
        <label>API key {ai.provider === 'custom' && <span className="muted">(optional)</span>}
          <div className="inline">
            <input type={showKey ? 'text' : 'password'} value={ai.apiKey} autoComplete="off" spellCheck={false}
              onChange={(e) => setAI({ ...ai, apiKey: e.target.value.trim() })} placeholder={preset.keyHint} />
            <button className="btn ghost sm" onClick={() => setShowKey((s) => !s)}>{showKey ? 'Hide' : 'Show'}</button>
          </div>
        </label>
        {preset.keyUrl && <a className="link small" href={preset.keyUrl} target="_blank" rel="noreferrer">Get a {preset.label} key ↗</a>}
        <label>Model<input value={ai.model} onChange={(e) => setAI({ ...ai, model: e.target.value.trim() })} spellCheck={false} /></label>
        <details>
          <summary>Advanced</summary>
          <label>Base URL<input value={ai.baseUrl} onChange={(e) => setAI({ ...ai, baseUrl: e.target.value.trim() })} spellCheck={false} /></label>
          <p className="muted small">For Ollama, start it with <code>OLLAMA_ORIGINS=*</code> so the browser may call it.</p>
        </details>
        <label className="toggle-row"><input type="checkbox" checked={ai.sendImage} onChange={(e) => setAI({ ...ai, sendImage: e.target.checked })} />
          Also send the photo (lets vision models double-check letters)</label>
        <div className="row-actions">
          <button className="btn primary sm" onClick={runTest} disabled={!aiReady(ai) || testing || !online}>{testing ? 'Testing…' : 'Test connection'}</button>
          {!online && <span className="muted small">Offline — connect to test</span>}
          {aiReady(ai) && <button className="btn ghost sm" onClick={() => setAI({ ...ai, apiKey: '' })}>Remove key</button>}
        </div>
        {test && <p className={test.startsWith('✓') ? 'ok-text small' : 'error'}>{test}</p>}
      </section>

      <section className="card set">
        <h3>Offline</h3>
        <ul className="status-list">
          <li><span className={`dot ${engine === 'ready' ? 'ok' : engine === 'error' ? 'bad' : ''}`} /><span>Reader model {engine === 'ready' ? 'loaded on this device' : engine === 'error' ? 'failed to load' : 'loading…'}</span></li>
          <li><span className={`dot ${offlineReady ? 'ok' : ''}`} /><span>{offlineReady ? 'App saved for offline use' : offlineReady === false ? 'Offline copy not ready yet (open once while online)' : 'Checking offline copy…'}</span></li>
          <li><span className="dot ok" /><span>{counts.scans} saved {counts.scans === 1 ? 'stone' : 'stones'} · {counts.corrections} {counts.corrections === 1 ? 'correction' : 'corrections'}{usage ? ` · ${fmt(usage.used)} used` : ''}</span></li>
          <li><span className={`dot ${persisted ? 'ok' : ''}`} />
            <span>{persisted ? 'Storage protected from automatic clean-up' : 'Browser may clear storage when space is low. '}
              {!persisted && <button className="link small" onClick={async () => setPersisted(await requestPersistence())}>Protect it</button>}</span></li>
        </ul>
      </section>

      <section className="card set">
        <h3>Reading</h3>
        <div className="seg compact" role="radiogroup" aria-label="Reading mode">
          {([['thorough', 'Thorough'], ['fast', 'Fast']] as [ScanMode, string][]).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={scanMode === k} className={scanMode === k ? 'on' : ''}
              onClick={() => { setScanMode(k); saveScanMode(k) }}>{l}</button>
          ))}
        </div>
        <p className="muted small">{scanMode === 'thorough'
          ? 'The photo is read both ways (dark and light letters) and the reading that looks most like letters is kept. Unsure letters are read again, slightly turned. Best for worn stone; up to twice as long.'
          : 'One pass, letters read once. Quickest, for clear and upright carvings.'}</p>
        <label className="check">
          <input type="checkbox" checked={strict} onChange={(e) => { setStrict(e.target.checked); saveStrict(e.target.checked) }} />
          Strict checking — mark every letter the reader is less than 70% sure of (normally 45%)
        </label>
      </section>

      <section className="card set">
        <h3>Appearance</h3>
        <div className="seg compact">
          {(['system', 'light', 'dark'] as Theme[]).map((t) => (
            <button key={t} className={theme === t ? 'on' : ''} onClick={() => onTheme(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
          ))}
        </div>
      </section>

      {!isStandalone() && (
        <section className="card set">
          <h3>Install the app</h3>
          <InstallHelp ios={isIOS()} />
        </section>
      )}

      <section className="card set">
        <h3>Your data</h3>
        <p className="muted small">Corrections are labelled letter crops — useful to train a better reader.</p>
        <div className="row-actions wrap">
          <button className="btn ghost sm" onClick={exportCorrections} disabled={!counts.corrections}><IconDownload size={16} /> Corrections (.zip)</button>
          <button className="btn ghost sm danger" onClick={wipe}><IconTrash size={16} /> Delete all data</button>
        </div>
      </section>

      <section className="card set about">
        <h3>About</h3>
        <p><b>BrahmiLens</b> (<span className="tamil">கல்மொழி</span>, “language of stone”) reads and writes Tamil-Brahmi (Tamiḻi), the earliest Tamil script.
          The reader runs on your device: image clean-up, letter finding and a small neural network trained on real handwritten Brahmi letters, letters modelled on real inscriptions, and simulated carvings.
          The writer turns English or Tamil into Tamil-Brahmi and carves it as a stone picture.</p>
        <p className="muted small">Readings are machine output. Check unsure letters and consult an epigraphist before citing.
          Fonts: Noto Sans Brahmi, Noto Serif Tamil (SIL OFL). Map outline: Natural Earth via world-atlas; street map © OpenStreetMap contributors.
          Built by The Flight Tech Labs. Version 1.1.</p>
        <p className="small"><a href={RELEASES} target="_blank" rel="noreferrer">Android &amp; iPhone apps</a> · <a href={SOURCE_URL} target="_blank" rel="noreferrer">Source code</a></p>
      </section>
    </div>
  )
}
