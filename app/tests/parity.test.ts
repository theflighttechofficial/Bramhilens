// Checks that the on-device TypeScript engine reproduces the Python reference pipeline.
// Run: npm run test:engine   (generates fixtures with Python first)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { processGray } from '../src/engine/process.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const fx = `${here}fixtures/`
if (!existsSync(`${fx}meta.json`)) {
  execFileSync('python3', [`${here}../../training/make_parity_fixtures.py`, fx], { stdio: 'inherit' })
}
const meta = JSON.parse(readFileSync(`${fx}meta.json`, 'utf8'))
const u8 = (p: string) => new Uint8Array(readFileSync(p))
const f32 = (p: string) => new Float32Array(readFileSync(p).buffer.slice(0))
let failures = 0
for (const m of meta) {
  const r = processGray(u8(`${fx}${m.i}_gray.u8`), m.w, m.h, 'auto', false)
  const enh = u8(`${fx}${m.i}_enh.u8`)
  let maxEnh = 0
  for (let k = 0; k < enh.length; k++) maxEnh = Math.max(maxEnh, Math.abs(enh[k] - r.enhanced[k]))
  const sameBoxes = JSON.stringify(m.lines) === JSON.stringify(r.lines.map((l) => l.map((g) => g.bbox)))
  const pt = f32(`${fx}${m.i}_tiles.f32`)
  let tileMae = 0
  if (sameBoxes) for (let k = 0; k < pt.length; k++) tileMae += Math.abs(pt[k] - r.tiles[k]) / Math.max(1, pt.length)
  const ok = sameBoxes && maxEnh <= 4 && tileMae < 0.01 && r.darkStrokes === m.dark
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'} panel ${m.i}: boxes ${sameBoxes ? 'identical' : 'DIFFER'}, max pixel diff ${maxEnh}, tile MAE ${tileMae.toFixed(5)}`)
}
console.log(failures ? `${failures} panel(s) differ` : 'engine parity OK')
process.exit(failures ? 1 : 0)
