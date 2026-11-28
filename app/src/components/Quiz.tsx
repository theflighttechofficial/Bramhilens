import { useEffect, useMemo, useState } from 'react'
import { BY_LABEL, CONSONANTS, VOWELS, type GlyphInfo } from '../lib/brahmi'
import { IconCheck, IconClose, IconPlay, IconTrophy } from './icons'

type Level = 'basic' | 'signs'
type Dir = 'b2t' | 't2b'
const ROUND = 10
const KEY = 'kalmozhi.quiz'

interface Best {
  score: number
  streak: number
  rounds: number
}

function loadBest(): Best {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? '')
    return { score: Number(j.score) || 0, streak: Number(j.streak) || 0, rounds: Number(j.rounds) || 0 }
  } catch {
    return { score: 0, streak: 0, rounds: 0 }
  }
}

function pool(level: Level): GlyphInfo[] {
  if (level === 'basic') return [...VOWELS.map((v) => BY_LABEL[`V:${v[0]}`]), ...CONSONANTS.map((c) => BY_LABEL[`${c[0]}:a`])]
  const out: GlyphInfo[] = []
  for (const [ck] of CONSONANTS) {
    for (const v of VOWELS) out.push(BY_LABEL[`${ck}:${v[0]}`])
    out.push(BY_LABEL[`${ck}:_`])
  }
  return out
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

interface Q {
  answer: GlyphInfo
  options: GlyphInfo[]
}

function makeRound(level: Level): Q[] {
  const p = pool(level)
  return shuffle(p).slice(0, ROUND).map((answer) => {
    // distractors: prefer the same consonant (signs level) or same row, so it is a real test
    const near = p.filter((g) => g.label !== answer.label && (level === 'signs' ? g.consonant === answer.consonant || g.vowel === answer.vowel : true))
    const options = shuffle([answer, ...shuffle(near).slice(0, 3)])
    return { answer, options }
  })
}

export function Quiz() {
  const [level, setLevel] = useState<Level>('basic')
  const [dir, setDir] = useState<Dir>('b2t')
  const [qs, setQs] = useState<Q[] | null>(null)
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [best, setBest] = useState<Best>(loadBest)
  const done = qs !== null && idx >= qs.length
  const q = qs && !done ? qs[idx] : null

  const start = () => {
    setQs(makeRound(level))
    setIdx(0)
    setPicked(null)
    setScore(0)
    setStreak(0)
  }

  useEffect(() => {
    if (!done) return
    setBest((b) => {
      const nb = { score: Math.max(b.score, score), streak: b.streak, rounds: b.rounds + 1 }
      localStorage.setItem(KEY, JSON.stringify(nb))
      return nb
    })
  }, [done, score])

  function choose(g: GlyphInfo) {
    if (!q || picked) return
    setPicked(g.label)
    const right = g.label === q.answer.label
    if (right) {
      setScore((s) => s + 1)
      setStreak((s) => {
        const ns = s + 1
        setBest((b) => {
          if (ns <= b.streak) return b
          const nb = { ...b, streak: ns }
          localStorage.setItem(KEY, JSON.stringify(nb))
          return nb
        })
        return ns
      })
      window.setTimeout(() => { setIdx((i) => i + 1); setPicked(null) }, 750)
    } else setStreak(0)
  }

  const verdict = useMemo(() => {
    if (score >= 9) return 'Epigrapher level!'
    if (score >= 7) return 'Sharp eyes.'
    if (score >= 4) return 'Getting there.'
    return 'Keep practising — the chart below helps.'
  }, [score])

  if (!qs) {
    return (
      <div className="quiz card">
        <div className="quiz-intro">
          <div>
            <h3>Letter quiz</h3>
            <p className="muted">Can you read like an epigrapher? Ten letters, four choices each.</p>
          </div>
          <div className="quiz-best"><IconTrophy size={18} /> Best {best.score}/{ROUND} · streak {best.streak}</div>
        </div>
        <div className="quiz-opts">
          <div className="seg compact" role="radiogroup" aria-label="Level">
            <button role="radio" aria-checked={level === 'basic'} className={level === 'basic' ? 'on' : ''} onClick={() => setLevel('basic')}>Basic letters</button>
            <button role="radio" aria-checked={level === 'signs'} className={level === 'signs' ? 'on' : ''} onClick={() => setLevel('signs')}>With vowel signs</button>
          </div>
          <div className="seg compact" role="radiogroup" aria-label="Direction">
            <button role="radio" aria-checked={dir === 'b2t'} className={dir === 'b2t' ? 'on' : ''} onClick={() => setDir('b2t')}>Old → modern</button>
            <button role="radio" aria-checked={dir === 't2b'} className={dir === 't2b' ? 'on' : ''} onClick={() => setDir('t2b')}>Modern → old</button>
          </div>
        </div>
        <button className="btn primary" onClick={start}><IconPlay size={16} /> Start quiz</button>
      </div>
    )
  }

  if (done) {
    return (
      <div className="quiz card quiz-done">
        <p className="quiz-score">{score}<small>/{ROUND}</small></p>
        <p><b>{verdict}</b></p>
        <p className="muted small">Best score {best.score}/{ROUND} · best streak {best.streak} · {best.rounds} rounds played</p>
        <div className="quiz-end">
          <button className="btn primary" onClick={start}><IconPlay size={16} /> Play again</button>
          <button className="btn ghost" onClick={() => setQs(null)}>Change level</button>
        </div>
      </div>
    )
  }

  return (
    <div className="quiz card">
      <div className="quiz-top">
        <span>Question {idx + 1} / {ROUND}</span>
        <span className="quiz-streak">{streak > 1 ? `🔥 ${streak} in a row` : `Score ${score}`}</span>
      </div>
      <div className="quiz-bar"><div style={{ width: `${(idx / ROUND) * 100}%` }} /></div>
      <p className="quiz-ask muted">{dir === 'b2t' ? 'Which modern Tamil letter is this?' : 'Which Tamil-Brahmi letter is this?'}</p>
      <p className={`quiz-prompt ${dir === 'b2t' ? 'brahmi' : 'tamil'}`}>{dir === 'b2t' ? q!.answer.brahmi : q!.answer.tamil}</p>
      <div className="quiz-grid">
        {q!.options.map((g) => {
          const state = picked ? (g.label === q!.answer.label ? 'right' : g.label === picked ? 'wrong' : 'dim') : ''
          return (
            <button key={g.label} className={`quiz-opt ${state}`} onClick={() => choose(g)} disabled={!!picked}>
              <span className={dir === 'b2t' ? 'tamil' : 'brahmi'}>{dir === 'b2t' ? g.tamil : g.brahmi}</span>
              {state === 'right' && <IconCheck size={16} />}
              {state === 'wrong' && <IconClose size={16} />}
            </button>
          )
        })}
      </div>
      {picked && picked !== q!.answer.label && (
        <div className="quiz-miss">
          <span>It is <b className="tamil">{q!.answer.tamil}</b> <i>({q!.answer.iso})</i></span>
          <button className="btn primary sm" onClick={() => { setIdx((i) => i + 1); setPicked(null) }}>Next</button>
        </div>
      )}
    </div>
  )
}
