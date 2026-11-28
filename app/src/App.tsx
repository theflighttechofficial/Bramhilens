import { useEffect, useState } from 'react'
import { IconBook, IconCamera, IconCompass, IconLibrary, IconOffline, IconPen, IconSettings } from './components/icons'
import { Onboarding, needsOnboarding } from './components/Onboarding'
import { warmUp } from './engine/client'
import { applyTheme, loadTheme, useOnline, type Theme } from './lib/prefs'
import type { ReadRequest, SavedScan } from './types'
import { ReadView } from './views/ReadView'
import { WriteView } from './views/WriteView'
import { ExploreView } from './views/ExploreView'
import { LibraryView } from './views/LibraryView'
import { LearnView } from './views/LearnView'
import { SettingsView } from './views/SettingsView'

export type Tab = 'read' | 'write' | 'explore' | 'learn' | 'library' | 'settings'
export type EngineState = 'loading' | 'ready' | 'error'

const TABS: { key: Tab; label: string; Icon: typeof IconCamera }[] = [
  { key: 'read', label: 'Read', Icon: IconCamera },
  { key: 'write', label: 'Write', Icon: IconPen },
  { key: 'explore', label: 'Explore', Icon: IconCompass },
  { key: 'learn', label: 'Learn', Icon: IconBook },
  { key: 'library', label: 'Library', Icon: IconLibrary },
]

const initialTab = (): Tab => {
  const h = location.hash.replace('#', '') as Tab
  return ['read', 'write', 'explore', 'learn', 'library', 'settings'].includes(h) ? h : 'read'
}

export default function App() {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [engine, setEngine] = useState<EngineState>('loading')
  const [engineError, setEngineError] = useState('')
  const [openScan, setOpenScan] = useState<SavedScan | null>(null)
  const [readRequest, setReadRequest] = useState<ReadRequest | null>(null)
  const [libraryKey, setLibraryKey] = useState(0)
  const [onboard, setOnboard] = useState(needsOnboarding)
  const online = useOnline()

  useEffect(() => applyTheme(theme), [theme])
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const h = () => theme === 'system' && applyTheme('system')
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [theme])
  useEffect(() => {
    warmUp().then(() => setEngine('ready'), (e) => { setEngine('error'); setEngineError(String(e?.message ?? e)) })
  }, [])

  function go(t: Tab) {
    setTab(t)
    history.replaceState(null, '', t === 'read' ? location.pathname + location.search : `#${t}`)
    window.scrollTo({ top: 0 })
  }

  function readBack(r: ReadRequest) {
    setReadRequest(r)
    go('read')
  }

  return (
    <div className="shell">
      <header className="appbar">
        <button className="brand" onClick={() => go('read')} aria-label="BrahmiLens home">
          <img src="./icons/icon-192.png" alt="" className="brand-mark" width={34} height={34} />
          <span className="brand-name">BrahmiLens</span>
        </button>
        <div className="appbar-status">
          {!online && <span className="pill warn"><IconOffline size={14} /> Offline</span>}
          <span className={`pill ${engine === 'ready' ? 'ok' : engine === 'error' ? 'bad' : ''}`} title={engineError || undefined}>
            <span className="dot" /> {engine === 'ready' ? 'Reader ready' : engine === 'error' ? 'Reader error' : 'Loading reader…'}
          </span>
        </div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map(({ key, label, Icon }) => (
            <button key={key} className={tab === key ? 'on' : ''} onClick={() => go(key)} aria-current={tab === key ? 'page' : undefined}>
              <Icon size={21} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
          <button className={`icon-btn gear ${tab === 'settings' ? 'on' : ''}`} onClick={() => go('settings')} aria-label="Settings" title="Settings">
            <IconSettings size={20} />
          </button>
      </header>

      <main>
        <div hidden={tab !== 'read'}>
          <ReadView engine={engine} online={online} openScan={openScan} onOpened={() => setOpenScan(null)}
            onSaved={() => setLibraryKey((k) => k + 1)} goSettings={() => go('settings')} goLibrary={() => go('library')}
            goWrite={() => go('write')} goExplore={() => go('explore')} goLearn={() => go('learn')} libraryKey={libraryKey}
            incoming={readRequest} onIncomingTaken={() => setReadRequest(null)} />
        </div>
        <div hidden={tab !== 'write'}>
          <WriteView online={online} goSettings={() => go('settings')} onReadBack={readBack} />
        </div>
        {tab === 'explore' && <ExploreView online={online} onReadBack={readBack} />}
        {tab === 'library' && (
          <LibraryView refreshKey={libraryKey} online={online} onOpen={(s) => { setOpenScan(s); go('read') }} />
        )}
        {tab === 'learn' && <LearnView goWrite={() => go('write')} />}
        {tab === 'settings' && <SettingsView theme={theme} onTheme={setTheme} engine={engine} online={online} onDataChanged={() => setLibraryKey((k) => k + 1)} />}
      </main>
      {onboard && <Onboarding onDone={() => setOnboard(false)} />}
    </div>
  )
}
