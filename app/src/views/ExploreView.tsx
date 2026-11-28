import { useMemo, useState } from 'react'
import { GeoJSON, MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { GeoJsonObject } from 'geojson'
import world from '../assets/explore-world.json'
import { INSCRIPTIONS, type FindKind, type Inscription } from '../data/inscriptions'
import { carveBrahmi, cropCanvas, type StoneStyle } from '../lib/carve'
import { toBrahmi } from '../lib/writer'
import type { ReadRequest } from '../types'
import { IconCamera, IconInfo, IconMap, IconList } from '../components/icons'

const pin = L.divIcon({ className: 'pin', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 22], popupAnchor: [0, -20] })
const pinDebated = L.divIcon({ className: 'pin debated', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 22], popupAnchor: [0, -20] })

const KIND_LABEL: Record<FindKind, string> = { cave: 'Cave inscription', pottery: 'On pottery', touchstone: 'Touchstone' }
const STYLE_FOR: Record<FindKind, StoneStyle> = { cave: 'granite', pottery: 'potsherd', touchstone: 'chalk' }
type Filter = 'all' | 'cave' | 'pottery' | 'abroad'

function eraLabel(y: number) {
  const ago = 2026 - y
  return `about ${(Math.round(ago / 100) * 100).toLocaleString('en-IN')} years ago`
}

export function ExploreView({ online, onReadBack }: { online: boolean; onReadBack: (r: ReadRequest) => void }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useState<'list' | 'map'>('list')
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const shown = useMemo(() => {
    const list = INSCRIPTIONS.filter((i) =>
      filter === 'all' ? true : filter === 'abroad' ? !i.region.includes('India') : filter === 'pottery' ? i.kind !== 'cave' : i.kind === 'cave')
    return [...list].sort((a, b) => a.year - b.year)
  }, [filter])

  async function tryReader(i: Inscription) {
    setBusy(i.id)
    try {
      const c = await carveBrahmi(toBrahmi(i.sample.tamil), { style: STYLE_FOR[i.kind], seed: i.id.length * 7 })
      onReadBack({ canvas: cropCanvas(c.readable, c.textRect), polarity: c.polarity, expected: i.sample.tamil, label: i.name })
    } finally {
      setBusy(null)
    }
  }

  function focus(id: string) {
    setOpen(id)
    setView('list')
    requestAnimationFrame(() => document.getElementById(`find-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }

  return (
    <div className="explore">
      <header className="page-head">
        <div>
          <h2>Famous inscriptions</h2>
          <p className="muted">Where Tamil writing begins — from cave beds near Madurai to the ports of Egypt and Thailand.</p>
        </div>
        <div className="seg compact" role="tablist">
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')} aria-selected={view === 'list'} role="tab"><IconList size={17} /> List</button>
          <button className={view === 'map' ? 'on' : ''} onClick={() => setView('map')} aria-selected={view === 'map'} role="tab"><IconMap size={17} /> Map</button>
        </div>
      </header>

      <div className="filter-row" role="radiogroup" aria-label="Filter">
        {([['all', 'All'], ['cave', 'Cave inscriptions'], ['pottery', 'Pots & objects'], ['abroad', 'Found abroad']] as [Filter, string][]).map(([k, l]) => (
          <button key={k} role="radio" aria-checked={filter === k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>

      {view === 'map' && (
        <div className="map card explore-map">
          <MapContainer center={[17, 62]} zoom={3} minZoom={2} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
            <GeoJSON data={world as unknown as GeoJsonObject} style={{ color: '#a8321f', weight: 1, fillColor: '#c4892c', fillOpacity: 0.12 }} />
            {online && <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />}
            {shown.map((i) => (
              <Marker key={i.id} position={[i.lat, i.lng]} icon={i.debated ? pinDebated : pin}>
                <Popup>
                  <b>{i.name}</b><br />
                  <span className="muted">{i.date}</span><br />
                  <span className="brahmi">{toBrahmi(i.sample.tamil)}</span><br />
                  <button className="link" onClick={() => focus(i.id)}>Read the story</button>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
          {!online && <p className="map-note">Offline: outline map. Street map appears when you are online.</p>}
        </div>
      )}

      {view === 'list' && (
        <ol className="finds">
          {shown.map((i) => {
            const isOpen = open === i.id
            return (
              <li key={i.id} id={`find-${i.id}`} className={`card find ${isOpen ? 'open' : ''}`}>
                <button className="find-head" onClick={() => setOpen(isOpen ? null : i.id)} aria-expanded={isOpen}>
                  <span className="find-when">{i.date.split('(')[0].trim()}<small>{eraLabel(i.year)}</small></span>
                  <span className="find-title">
                    <b>{i.name}</b>
                    <small>{i.place} · {i.region}</small>
                  </span>
                  <span className="find-badges">
                    <span className={`badge k-${i.kind}`}>{KIND_LABEL[i.kind]}</span>
                    {i.debated && <span className="badge k-debated">Debated</span>}
                  </span>
                </button>
                <div className="find-sample">
                  <span className="brahmi">{toBrahmi(i.sample.tamil)}</span>
                  <span className="tamil">{i.sample.tamil}</span>
                  <small><i>{i.sample.iso}</i> — {i.sample.meaning}</small>
                </div>
                <p>{i.summary}</p>
                {isOpen && (
                  <>
                    <p><b>Why it matters.</b> {i.why}</p>
                    {i.debated && <p className="note warn"><IconInfo size={15} /> <span><b>Debated.</b> {i.debated}</span></p>}
                    <p className="sources small">Sources: {i.sources.map((s, n) => (
                      <span key={s.url}>{n > 0 && ' · '}<a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></span>
                    ))}</p>
                  </>
                )}
                <div className="find-actions">
                  <button className="btn ghost sm" onClick={() => tryReader(i)} disabled={busy === i.id}>
                    <IconCamera size={16} /> {busy === i.id ? 'Carving…' : 'Carve it & let the reader try'}
                  </button>
                  <button className="link" onClick={() => setOpen(isOpen ? null : i.id)}>{isOpen ? 'Less' : 'Why it matters'}</button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <p className="muted small center">The carving is a fresh recreation of the key words, not a photo of the original stone.</p>
    </div>
  )
}
