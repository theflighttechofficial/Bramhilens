// Extract an offline base map (India + Sri Lanka outlines) from world-atlas for the Library map.
import { readFileSync, writeFileSync } from 'node:fs'
import { feature } from 'topojson-client'
const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)))
const all = feature(topo, topo.objects.countries)
const keep = new Set(['356', '144'])
const round = (c) => (typeof c[0] === 'number' ? [Math.round(c[0] * 1000) / 1000, Math.round(c[1] * 1000) / 1000] : c.map(round))
const out = { type: 'FeatureCollection', features: all.features.filter((f) => keep.has(String(f.id))).map((f) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: { type: f.geometry.type, coordinates: round(f.geometry.coordinates) } })) }
writeFileSync(new URL('../src/assets/south-asia.json', import.meta.url), JSON.stringify(out))
console.log('features', out.features.map((f) => f.properties.name), JSON.stringify(out).length, 'bytes')

// Wider outline (Egypt to Thailand) for the Explore map, from the lighter 110m dataset.
const topo110 = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-110m.json', import.meta.url)))
const world = feature(topo110, topo110.objects.countries)
const inBox = (g) => {
  const pts = JSON.stringify(g.coordinates).match(/-?\d+(\.\d+)?,-?\d+(\.\d+)?/g) ?? []
  return pts.some((p) => {
    const [x, y] = p.split(',').map(Number)
    return x > 22 && x < 112 && y > -8 && y < 38
  })
}
const round2 = (c) => (typeof c[0] === 'number' ? [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100] : c.map(round2))
const wide = { type: 'FeatureCollection', features: world.features.filter((f) => f.geometry && inBox(f.geometry)).map((f) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: { type: f.geometry.type, coordinates: round2(f.geometry.coordinates) } })) }
writeFileSync(new URL('../src/assets/explore-world.json', import.meta.url), JSON.stringify(wide))
console.log('explore features', wide.features.length, JSON.stringify(wide).length, 'bytes')
