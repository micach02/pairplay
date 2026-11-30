import { describe, it, expect } from 'vitest'
import { fitWithin, prepareImage, shouldShrink } from '../../src/utils/image.js'
import { NOTE_CATEGORIES, NOTE_TEMPLATES, surpriseNote } from '../../src/data/loveNoteTemplates.js'
import { noteSnippet } from '../../src/components/notes/NoteBubble.jsx'

const file = (type, size, name = 'a.jpg') => new File([new Uint8Array(size)], name, { type })

describe('fitWithin', () => {
  it('scales the longer side down to the limit and keeps the shape', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200, scaled: true })
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600, scaled: true })
  })
  it('never scales up, and never produces a zero side', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600, scaled: false })
    expect(fitWithin(1600, 1600, 1600).scaled).toBe(false)
    expect(fitWithin(10000, 1, 1600)).toEqual({ width: 1600, height: 1, scaled: true })
    expect(fitWithin(0, 0, 1600).scaled).toBe(false)
  })
})

describe('shouldShrink / prepareImage', () => {
  it('only big, non-GIF images are worth re-encoding', () => {
    expect(shouldShrink(file('image/jpeg', 5 * 1024 * 1024))).toBe(true)
    expect(shouldShrink(file('image/jpeg', 200 * 1024))).toBe(false)
    expect(shouldShrink(file('image/gif', 9 * 1024 * 1024))).toBe(false)        // animated GIFs stay as they are
  })
  it('hands back the very same file when it is small, a GIF, or the browser cannot decode (never blocks sending)', async () => {
    for (const f of [file('image/jpeg', 1000), file('image/gif', 9 * 1024 * 1024), file('image/jpeg', 5 * 1024 * 1024)]) {
      expect(await prepareImage(f)).toBe(f)                                       // node has no createImageBitmap: the original is returned
    }
  })
})

describe('note ideas', () => {
  it('every category has several notes, and every note fits the limit', () => {
    expect(NOTE_CATEGORIES.length).toBeGreaterThanOrEqual(4)
    for (const c of NOTE_CATEGORIES) {
      expect(c.notes.length).toBeGreaterThanOrEqual(5)
      for (const n of c.notes) expect(n.length).toBeLessThan(200)
    }
  })
  it('no idea is repeated across categories', () => {
    expect(new Set(NOTE_TEMPLATES).size).toBe(NOTE_TEMPLATES.length)
  })
  it('"surprise me" never repeats the previous idea', () => {
    for (let i = 0; i < 40; i++) {
      const first = surpriseNote('')
      expect(surpriseNote(first)).not.toBe(first)
    }
  })
})

describe('noteSnippet', () => {
  it('shows the text, or a photo marker for a photo-only note, or nothing', () => {
    expect(noteSnippet({ body: '  hello  ' })).toBe('hello')
    expect(noteSnippet({ body: '', image_path: 'c/notes/a.jpg' })).toBe('📷 Photo')
    expect(noteSnippet({ body: 'caption', image_path: 'c/notes/a.jpg' })).toBe('caption')
    expect(noteSnippet(null)).toBe('')
  })
})
