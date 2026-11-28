// Optional sound effects synthesised with the Web Audio API (no audio files).
// Disabled by default until the user's setting is loaded, and for reduced-motion users.
let ctx = null
let enabled = false

export function setSoundEnabled(value) {
  enabled = Boolean(value)
}

function getCtx() {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tone(c, { freq, start = 0, dur = 0.18, type = 'sine', gain = 0.08, slideTo }) {
  const t0 = c.currentTime + start
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g).connect(c.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

const SOUNDS = {
  tap: (c) => tone(c, { freq: 520, dur: 0.08, gain: 0.05 }),
  submit: (c) => tone(c, { freq: 440, slideTo: 660, dur: 0.14 }),
  reveal: (c) => {
    tone(c, { freq: 392, dur: 0.12 })
    tone(c, { freq: 523, start: 0.1, dur: 0.12 })
    tone(c, { freq: 659, start: 0.2, dur: 0.2 })
  },
  match: (c) => {
    tone(c, { freq: 523, dur: 0.14, type: 'triangle' })
    tone(c, { freq: 659, start: 0.1, dur: 0.14, type: 'triangle' })
    tone(c, { freq: 784, start: 0.2, dur: 0.28, type: 'triangle' })
  },
  miss: (c) => tone(c, { freq: 330, slideTo: 247, dur: 0.22, type: 'sine', gain: 0.06 }),
  tick: (c) => tone(c, { freq: 880, dur: 0.05, gain: 0.04 }),
  win: (c) => {
    ;[523, 659, 784, 1046].forEach((f, i) => tone(c, { freq: f, start: i * 0.11, dur: 0.22, type: 'triangle' }))
  },
}

export function playSound(name) {
  if (!enabled) return
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  try {
    const c = getCtx()
    if (c && SOUNDS[name]) SOUNDS[name](c)
  } catch {
    /* audio is a nicety; never break the game */
  }
}
