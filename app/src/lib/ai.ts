// Optional online interpretation with the user's own API key.
// Calls go straight from the device to the provider; the key never leaves this device otherwise.

export type Provider = 'anthropic' | 'openai' | 'gemini' | 'openrouter' | 'custom'

export interface AISettings {
  provider: Provider
  apiKey: string
  model: string
  baseUrl: string
  sendImage: boolean
}

export interface AIResult {
  english: string
  tamil: string
  explanation: string
  uncertain: string
  provider: Provider
  model: string
  at: number
}

export const PRESETS: Record<Provider, { label: string; baseUrl: string; model: string; keyHint: string; keyUrl: string }> = {
  anthropic: { label: 'Claude (Anthropic)', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5', keyHint: 'sk-ant-…', keyUrl: 'https://console.anthropic.com/settings/keys' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-6.2-sol', keyHint: 'sk-…', keyUrl: 'https://platform.openai.com/api-keys' },
  gemini: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-3.8-flash', keyHint: 'AIza…', keyUrl: 'https://aistudio.google.com/apikey' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openrouter/auto', keyHint: 'sk-or-…', keyUrl: 'https://openrouter.ai/keys' },
  custom: { label: 'Custom (OpenAI-compatible, e.g. Ollama)', baseUrl: 'http://localhost:11434/v1', model: 'qwen3:4b', keyHint: 'optional', keyUrl: '' },
}

const KEY = 'kalmozhi.ai'

export function loadAI(): AISettings {
  const def: AISettings = { provider: 'anthropic', apiKey: '', model: PRESETS.anthropic.model, baseUrl: PRESETS.anthropic.baseUrl, sendImage: false }
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...def, ...JSON.parse(raw) } : def
  } catch {
    return def
  }
}

export function saveAI(s: AISettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* storage unavailable */
  }
}

export function aiReady(s: AISettings): boolean {
  return s.provider === 'custom' ? !!s.baseUrl && !!s.model : !!s.apiKey && !!s.model
}

const SYSTEM = `You help visitors understand early Tamil stone inscriptions written in Tamil-Brahmi (3rd c. BCE – 6th c. CE).
You get a machine transcription with per-glyph uncertainty marks ([?] after a doubtful letter), a romanization, and glossary hints.
Rules:
1. Never present a guess as fact. Prefer "probably" / "may" when the reading is uncertain.
2. If uncertain glyphs could change the meaning, say which reading alternatives matter.
3. Most early Tamil-Brahmi cave inscriptions record the gift of a rock bed (paḷi) to Jaina or Buddhist ascetics and name the donor, family, village or ruler. Use this as context, not certainty.
4. Keep proper names as names (transliterate them), do not translate them.
Return ONLY a JSON object with these string fields:
"english": a natural English translation (1–3 sentences),
"modern_tamil": the same meaning in simple modern Tamil,
"explanation": 2–4 short sentences on what the record is and why you read it so,
"uncertain_notes": which letters/words are doubtful and how alternatives would change the meaning ("" if none).`

export interface AIInput {
  brahmi: string
  tamil: string
  marked: string
  iso: string
  glossary: string[]
  imageDataUrl?: string // JPEG data URL, only sent when the user allows it
}

function userText(i: AIInput): string {
  return [
    `Tamil-Brahmi (machine reading): ${i.brahmi}`,
    `Modern Tamil letters, [?] = uncertain: ${i.marked}`,
    `ISO 15919: ${i.iso}`,
    `Glossary hints:\n${i.glossary.length ? i.glossary.map((g) => `- ${g}`).join('\n') : '- none'}`,
    i.imageDataUrl ? 'A photo of the inscription is attached; use it to sanity-check doubtful letters.' : '',
  ].filter(Boolean).join('\n\n')
}

function parse(text: string): Omit<AIResult, 'provider' | 'model' | 'at'> {
  const m = text.match(/\{[\s\S]*\}/)
  if (m) {
    try {
      const j = JSON.parse(m[0])
      return {
        english: String(j.english ?? ''),
        tamil: String(j.modern_tamil ?? j.tamil ?? ''),
        explanation: String(j.explanation ?? ''),
        uncertain: String(j.uncertain_notes ?? j.uncertain ?? ''),
      }
    } catch {
      /* fall through */
    }
  }
  return { english: text.trim(), tamil: '', explanation: '', uncertain: '' }
}

async function post(url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal): Promise<any> {
  let r: Response
  try {
    r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new Error('Could not reach the AI service. Check your internet connection (and CORS settings for local servers).')
  }
  const text = await r.text()
  if (!r.ok) {
    let msg = text.slice(0, 300)
    try {
      const j = JSON.parse(text)
      msg = j.error?.message ?? j.message ?? msg
    } catch {
      /* not JSON */
    }
    throw new Error(`${r.status}: ${msg}`)
  }
  return JSON.parse(text)
}

/** Send one prompt to the configured provider and return the raw text answer. */
async function complete(s: AISettings, system: string, text: string, img: string | undefined, json: boolean, signal?: AbortSignal): Promise<string> {
  if (!aiReady(s)) throw new Error('Add an API key in Settings first.')
  const base = (s.baseUrl || PRESETS[s.provider].baseUrl).replace(/\/+$/, '')
  const b64 = img?.split(',')[1]
  let out: string
  if (s.provider === 'anthropic') {
    const content: unknown[] = []
    if (b64) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } })
    content.push({ type: 'text', text })
    const j = await post(`${base}/v1/messages`, {
      'x-api-key': s.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    }, { model: s.model, max_tokens: 1200, system, messages: [{ role: 'user', content }] }, signal)
    out = (j.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n')
  } else if (s.provider === 'gemini') {
    const parts: unknown[] = [{ text }]
    if (b64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: b64 } })
    const j = await post(`${base}/models/${encodeURIComponent(s.model)}:generateContent`, { 'x-goog-api-key': s.apiKey }, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
    }, signal)
    out = (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('')
  } else {
    const content: unknown[] = [{ type: 'text', text }]
    if (img) content.push({ type: 'image_url', image_url: { url: img } })
    const headers: Record<string, string> = {}
    if (s.apiKey) headers.Authorization = `Bearer ${s.apiKey}`
    if (s.provider === 'openrouter') {
      headers['HTTP-Referer'] = location.origin
      headers['X-Title'] = 'BrahmiLens'
    }
    const j = await post(`${base}/chat/completions`, headers, {
      model: s.model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: img ? content : text }],
    }, signal)
    out = j.choices?.[0]?.message?.content ?? ''
  }
  if (!out) throw new Error('The AI service returned an empty answer.')
  return out
}

export async function interpret(s: AISettings, input: AIInput, signal?: AbortSignal): Promise<AIResult> {
  const img = s.sendImage && input.imageDataUrl ? input.imageDataUrl : undefined
  const out = await complete(s, SYSTEM, userText(input), img, true, signal)
  return { ...parse(out), provider: s.provider, model: s.model, at: Date.now() }
}

const WRITE_SYSTEM = `You translate English into Tamil so it can be written in Tamil-Brahmi, the script of the earliest Tamil inscriptions.
Rules:
- Translate the meaning naturally into simple, correct written Tamil (not word-for-word).
- Keep personal names and place names, writing them in Tamil letters the way a Tamil speaker would.
- Prefer pure Tamil words over Sanskrit loans, and avoid the Grantha letters ஜ ஷ ஸ ஹ க்ஷ ஶ when a natural Tamil spelling exists, because Tamil-Brahmi has no letters for them.
- Reply ONLY with JSON: {"tamil": "<Tamil text>", "note": "<one short English sentence about any word choice, or empty>"}`

export interface WriteAIResult {
  tamil: string
  note: string
  provider: Provider
  model: string
}

/** Translate English into Tamil with the user's AI provider (used by the Write tab when online). */
export async function translateToTamil(s: AISettings, english: string, signal?: AbortSignal): Promise<WriteAIResult> {
  const out = await complete(s, WRITE_SYSTEM, `English: ${english.trim()}`, undefined, true, signal)
  let tamil = ''
  let note = ''
  const m = out.match(/\{[\s\S]*\}/)
  if (m) {
    try {
      const j = JSON.parse(m[0])
      tamil = String(j.tamil ?? '').trim()
      note = String(j.note ?? '').trim()
    } catch {
      /* fall through */
    }
  }
  if (!tamil) tamil = out.replace(/[^\u0B80-\u0BFF\s.,!?]/g, '').trim()
  if (!/[\u0B80-\u0BFF]/.test(tamil)) throw new Error('The AI answer did not contain Tamil text.')
  return { tamil, note, provider: s.provider, model: s.model }
}
