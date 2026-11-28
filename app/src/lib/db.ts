// On-device storage (IndexedDB): saved scans and glyph corrections.
import { clear, createStore, del, entries, get, set } from 'idb-keyval'
import type { CorrectionRecord, SavedScan } from '../types'

const scans = createStore('kalmozhi-scans', 'scans')
const corrections = createStore('kalmozhi-corrections', 'corrections')

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export async function saveScan(s: SavedScan): Promise<void> {
  await set(s.id, s, scans)
}

export async function getScan(id: string): Promise<SavedScan | undefined> {
  return get(id, scans)
}

export async function listScans(): Promise<SavedScan[]> {
  const all = (await entries<string, SavedScan>(scans)).map(([, v]) => v)
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function deleteScan(id: string): Promise<void> {
  await del(id, scans)
}

export async function addCorrection(c: CorrectionRecord): Promise<void> {
  await set(c.id, c, corrections)
}

export async function listCorrections(): Promise<CorrectionRecord[]> {
  return (await entries<string, CorrectionRecord>(corrections)).map(([, v]) => v).sort((a, b) => a.createdAt - b.createdAt)
}

export async function clearAll(): Promise<void> {
  await clear(scans)
  await clear(corrections)
}

export async function storageUsage(): Promise<{ used: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.()
    return e ? { used: e.usage ?? 0, quota: e.quota ?? 0 } : null
  } catch {
    return null
  }
}

export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
