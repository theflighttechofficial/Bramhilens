import { useEffect, useState } from 'react'
import { loadAI, saveAI, type AISettings } from './ai'

export type Theme = 'system' | 'light' | 'dark'

const THEME_KEY = 'kalmozhi.theme'

export function loadTheme(): Theme {
  try {
    return (localStorage.getItem(THEME_KEY) as Theme) || 'system'
  } catch {
    return 'system'
  }
}

export function applyTheme(t: Theme) {
  try {
    localStorage.setItem(THEME_KEY, t)
  } catch {
    /* ignore */
  }
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14120f' : '#ece4d6')
}

const AI_EVENT = 'kalmozhi:ai'

/** Shared AI settings with live updates across components. */
export function useAISettings(): [AISettings, (s: AISettings) => void] {
  const [s, setS] = useState<AISettings>(loadAI)
  useEffect(() => {
    const h = () => setS(loadAI())
    window.addEventListener(AI_EVENT, h)
    return () => window.removeEventListener(AI_EVENT, h)
  }, [])
  return [s, (next) => {
    saveAI(next)
    setS(next)
    window.dispatchEvent(new Event(AI_EVENT))
  }]
}

export function useOnline(): boolean {
  const [on, setOn] = useState(navigator.onLine)
  useEffect(() => {
    const up = () => setOn(true)
    const down = () => setOn(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return on
}

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
