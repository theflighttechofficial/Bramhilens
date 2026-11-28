import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/noto-sans-brahmi/400.css'
import '@fontsource/noto-serif-tamil/400.css'
import '@fontsource/noto-serif-tamil/600.css'
import '@fontsource/fraunces/500.css'
import '@fontsource/fraunces/700.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/600.css'
import './styles.css'
import App from './App'
import { applyTheme, loadTheme } from './lib/prefs'
import { registerSW } from 'virtual:pwa-register'
import { Capacitor } from '@capacitor/core'

applyTheme(loadTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline support: cache the whole app (including the reader model) on first visit.
// Not needed inside the Android/iOS apps, which already ship every file.
if (location.protocol.startsWith('http') && !Capacitor.isNativePlatform()) registerSW({ immediate: true })
