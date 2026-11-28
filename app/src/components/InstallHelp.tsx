import { useEffect, useState } from 'react'

interface BIPEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

let deferred: BIPEvent | null = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as BIPEvent
})

export function InstallHelp({ ios }: { ios: boolean }) {
  const [canPrompt, setCanPrompt] = useState(!!deferred)
  useEffect(() => {
    const h = () => setCanPrompt(true)
    window.addEventListener('beforeinstallprompt', h)
    return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])

  if (canPrompt) {
    return (
      <div className="install">
        <p className="muted small">Install BrahmiLens as an app. It opens full-screen and works without internet.</p>
        <button className="btn primary sm" onClick={async () => { await deferred?.prompt(); deferred = null; setCanPrompt(false) }}>Install BrahmiLens</button>
      </div>
    )
  }
  return (
    <div className="install">
      {ios ? (
        <ol className="install-steps">
          <li>Open this page in <b>Safari</b>.</li>
          <li>Tap <b>Share</b> <span aria-hidden>⬆︎</span> at the bottom of the screen.</li>
          <li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li>
          <li>Open BrahmiLens from the home screen once while online — after that it works offline.</li>
        </ol>
      ) : (
        <ol className="install-steps">
          <li><b>Android (Chrome):</b> menu ⋮ → <b>Install app</b> (or <b>Add to Home screen</b>).</li>
          <li><b>Windows / Mac (Chrome or Edge):</b> click the install icon in the address bar, or menu → <b>Install BrahmiLens</b>.</li>
          <li>Open it once while online; after that it works offline.</li>
        </ol>
      )}
    </div>
  )
}
