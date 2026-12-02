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

/** Thorough = each letter is read under three slight rotations and the results averaged (slower, steadier). */
export type ScanMode = 'thorough' | 'fast'
const SCAN_KEY = 'kalmozhi.scanMode'
export function loadScanMode(): ScanMode {
  try {
    return localStorage.getItem(SCAN_KEY) === 'fast' ? 'fast' : 'thorough'
  } catch {
    return 'thorough'
  }
}
export function saveScanMode(m: ScanMode) {
  try {
    localStorage.setItem(SCAN_KEY, m)
  } catch {
    /* private mode */
  }
}

/** Strict checking: flag every letter the reader is less than 70% sure of (default 45%). The model's
 *  confidences are calibrated on held-out real letters, so "70%" means roughly 7 in 10 such letters are right. */
export const STRICT_UNCERTAIN = 0.7
const STRICT_KEY = 'kalmozhi.strict'
export function loadStrict(): boolean {
  try {
    return localStorage.getItem(STRICT_KEY) === '1'
  } catch {
    return false
  }
}
export function saveStrict(on: boolean) {
  try {
    localStorage.setItem(STRICT_KEY, on ? '1' : '0')
  } catch {
    /* private mode */
  }
}
