// Prepare the Capacitor web bundle: same build, but the app (app.html) becomes index.html.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
const src = new URL('../dist/', import.meta.url)
const out = new URL('../dist-native/', import.meta.url)
if (!existsSync(new URL('app.html', src))) throw new Error('Run vite build first')
rmSync(out, { recursive: true, force: true })
cpSync(src, out, { recursive: true })
writeFileSync(new URL('index.html', out), readFileSync(new URL('app.html', src)))
console.log('dist-native ready (app as index.html)')
