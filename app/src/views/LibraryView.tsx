import { useEffect, useMemo, useState } from 'react'
import { GeoJSON, MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { GeoJsonObject } from 'geojson'
import outline from '../assets/south-asia.json'
import type { SavedScan } from '../types'
import { deleteScan, listCorrections, listScans } from '../lib/db'
import { download, makeZip } from '../lib/zip'
import { IconDownload, IconList, IconMap, IconTrash } from '../components/icons'

const pin = L.divIcon({ className: 'pin', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 22], popupAnchor: [0, -20] })
const TAMIL_NADU: [number, number] = [10.9, 78.6]

export function LibraryView({ refreshKey, online, onOpen }: { refreshKey: number; online: boolean; onOpen: (s: SavedScan) => void }) {
  const [scans, setScans] = useState<SavedScan[] | null>(null)
  const [view, setView] = useState<'list' | 'map'>('list')
  const [q, setQ] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    listScans().then(setScans, () => setScans([]))
  }, [refreshKey, tick])

  const shown = useMemo(() => {
    if (!scans) return []
    const s = q.trim().toLowerCase()
    if (!s) return scans
    return scans.filter((x) => [x.title, x.place, x.notes, x.reading.text.tamil, x.reading.text.iso].some((v) => v?.toLowerCase().includes(s)))
  }, [scans, q])
  const located = shown.filter((s) => s.lat != null && s.lon != null)

  async function remove(s: SavedScan) {
    if (!confirm(`Delete “${s.title || 'Untitled stone'}” from this device? This cannot be undone.`)) return
    await deleteScan(s.id)
    setTick((t) => t + 1)
  }

  async function exportAll() {
    if (!scans) return
    const geo = {
      type: 'FeatureCollection',
      features: scans.map((s) => ({
        type: 'Feature',
        geometry: s.lat != null && s.lon != null ? { type: 'Point', coordinates: [s.lon, s.lat] } : null,
        properties: {
          id: s.id, title: s.title, place: s.place, notes: s.notes, created: new Date(s.createdAt).toISOString(),
          brahmi: s.reading.text.brahmi, tamil: s.reading.text.tamil, iso: s.reading.text.iso,
          english: s.reading.ai?.english ?? null, mean_confidence: s.reading.stats.meanConfidence, image: `images/${s.id}.jpg`,
        },
      })),
    }
    const corr = await listCorrections()
    const zip = await makeZip([
      { name: 'library.geojson', data: JSON.stringify(geo, null, 2) },
      ...scans.map((s) => ({ name: `images/${s.id}.jpg`, data: s.image })),
      { name: 'corrections/labels.csv', data: ['file,label,predicted,scan_id', ...corr.map((c) => `crops/${c.id}.png,${c.label},${c.predicted},${c.scanId ?? ''}`)].join('\n') + '\n' },
      ...corr.map((c) => ({ name: `corrections/crops/${c.id}.png`, data: c.crop })),
    ])
    download(zip, `kalmozhi-library-${new Date().toISOString().slice(0, 10)}.zip`)
  }

  return (
    <div className="library">
      <header className="page-head">
        <div>
          <h2>Library</h2>
          <p className="muted">{scans ? `${scans.length} saved ${scans.length === 1 ? 'stone' : 'stones'} · stored on this device` : 'Loading…'}</p>
        </div>
        <div className="seg compact" role="tablist">
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')} aria-selected={view === 'list'} role="tab"><IconList size={17} /> List</button>
          <button className={view === 'map' ? 'on' : ''} onClick={() => setView('map')} aria-selected={view === 'map'} role="tab"><IconMap size={17} /> Map</button>
        </div>
      </header>

      <div className="lib-tools">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, place or text" aria-label="Search library" />
        <button className="btn ghost sm" onClick={exportAll} disabled={!scans?.length}><IconDownload size={16} /> Export</button>
      </div>

      {view === 'map' && (
        <div className="map card">
          <MapContainer center={TAMIL_NADU} zoom={6} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
            <GeoJSON data={outline as unknown as GeoJsonObject} style={{ color: '#a8321f', weight: 1.2, fillColor: '#c4892c', fillOpacity: 0.12 }} />
            {online && <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />}
            {located.map((s) => (
              <Marker key={s.id} position={[s.lat!, s.lon!]} icon={pin}>
                <Popup>
                  <b>{s.title || 'Untitled stone'}</b><br />
                  <span className="tamil">{s.reading.text.tamil}</span><br />
                  <button className="link" onClick={() => onOpen(s)}>Open reading</button>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
          {!online && <p className="map-note">Offline: showing outline map. Street map appears when you are online.</p>}
        </div>
      )}

      {view === 'list' && (
        <ul className="scan-list">
          {shown.map((s) => <ScanCard key={s.id} s={s} onOpen={() => onOpen(s)} onDelete={() => remove(s)} />)}
          {scans && shown.length === 0 && (
            <li className="empty card">
              <b>{scans.length ? 'No matches.' : 'Nothing saved yet.'}</b>
              <span className="muted">{scans.length ? 'Try another search.' : 'Read an inscription and tap Save. Everything stays on this device.'}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function ScanCard({ s, onOpen, onDelete }: { s: SavedScan; onOpen: () => void; onDelete: () => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const u = URL.createObjectURL(s.thumb)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [s.thumb])
  const pct = Math.round(s.reading.stats.meanConfidence * 100)
  return (
    <li className="scan card">
      <button className="scan-open" onClick={onOpen}>
        {url && <img src={url} alt="" />}
        <div className="scan-body">
          <b>{s.title || 'Untitled stone'}</b>
          <p className="brahmi">{s.reading.text.brahmi.replace(/\n/g, ' ')}</p>
          <p className="tamil">{s.reading.text.tamil.replace(/\n/g, ' · ')}</p>
          {s.reading.ai?.english && <p className="muted small">“{s.reading.ai.english}”</p>}
          <small className="muted">{[s.place, new Date(s.createdAt).toLocaleDateString(), `${pct}% sure`, s.lat != null ? '📍' : ''].filter(Boolean).join(' · ')}</small>
        </div>
      </button>
      <button className="icon-btn sm danger" onClick={onDelete} aria-label="Delete"><IconTrash size={16} /></button>
    </li>
  )
}
