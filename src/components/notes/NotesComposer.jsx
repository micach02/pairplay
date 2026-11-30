import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Send, Shuffle, Sparkles, X } from 'lucide-react'
import Button from '@/components/common/Button'
import { NOTE_CATEGORIES, surpriseNote } from '@/data/loveNoteTemplates'
import { useToast } from '@/contexts/ToastContext'
import { MEMORY_MAX_BYTES, MEMORY_TYPES, validateImage } from '@/utils/validation'
import { noteSnippet } from '@/components/notes/NoteBubble'
import { cn } from '@/utils/cn'

export const NOTE_MAX = 5000                    // matches the database limit (migration 11)

/**
 * Where notes are written: text (up to a whole letter), one optional photo (pick, paste or drop it), a reply banner,
 * and a panel of note ideas. `onSend({ body, file })` resolves true when the note went out, which clears the box.
 */
export default function NotesComposer({ onSend, sending, replying, replyingName, onCancelReply, initialText = '' }) {
  const toast = useToast()
  const [text, setText] = useState(initialText)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [ideas, setIdeas] = useState(false)
  const [cat, setCat] = useState(NOTE_CATEGORIES[0].key)
  const box = useRef(null)
  const fileInput = useRef(null)
  const lastIdea = useRef('')

  useEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 256)}px`
  }, [text])

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return undefined
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  // arriving with a prefilled note (e.g. from the daily question) puts the cursor at the end, ready to type
  useEffect(() => {
    const el = box.current
    if (initialText && el) {
      el.focus()
      el.setSelectionRange(initialText.length, initialText.length)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // replying focuses the box so you can just type
  useEffect(() => {
    if (replying) box.current?.focus()
  }, [replying])

  const pick = (f) => {
    if (!f) return
    const problem = validateImage(f, { maxBytes: MEMORY_MAX_BYTES, types: MEMORY_TYPES })
    if (problem) return toast.error(problem)
    setFile(f)
    box.current?.focus()
  }

  const submit = async () => {
    if (sending || (!text.trim() && !file)) return
    const ok = await onSend({ body: text.trim(), file })
    if (ok) {
      setText('')
      setFile(null)
      setIdeas(false)
    }
  }

  const useIdea = (t) => {
    lastIdea.current = t
    setText(t)
    setIdeas(false)
    box.current?.focus()
  }

  const canSend = Boolean(text.trim() || file)
  const imageFrom = (items) => [...(items || [])].find((i) => i.type?.startsWith('image/'))

  return (
    <div
      className={cn('rounded-3xl transition-shadow', dragging && 'ring-4 ring-primary-300')}
      onDragOver={(e) => {
        if ([...(e.dataTransfer?.types || [])].includes('Files')) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        pick(imageFrom(e.dataTransfer?.files))
      }}
    >
      {ideas && (
        <section className="mb-2 rounded-3xl border border-primary-100 bg-white p-3 shadow-card" aria-label="Note ideas">
          <div className="flex items-center justify-between gap-2">
            <ul className="no-scrollbar flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Idea mood">
              {NOTE_CATEGORIES.map((c) => (
                <li key={c.key}>
                  <button role="tab" aria-selected={cat === c.key} onClick={() => setCat(c.key)} className={cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold', cat === c.key ? 'bg-primary-600 text-white' : 'bg-canvas text-ink-soft hover:bg-primary-50')}>
                    <span aria-hidden>{c.emoji}</span> {c.label}
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="ghost" size="sm" icon={Shuffle} onClick={() => useIdea(surpriseNote(lastIdea.current))}>Surprise me</Button>
          </div>
          <ul className="mt-2 flex flex-wrap gap-2">
            {NOTE_CATEGORIES.find((c) => c.key === cat).notes.map((t) => (
              <li key={t}>
                <button onClick={() => useIdea(t)} className="rounded-2xl border border-primary-200 bg-white px-3 py-2 text-left text-xs font-bold text-primary-700 hover:bg-primary-50">{t}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {replying && (
        <div className="mb-2 flex items-start gap-2 rounded-2xl border-l-4 border-primary-400 bg-primary-50 px-3 py-2 text-sm" role="status">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold text-primary-700">Replying to {replyingName}</p>
            <p className="line-clamp-1 break-words font-semibold text-ink-soft">{noteSnippet(replying)}</p>
          </div>
          <button type="button" onClick={onCancelReply} aria-label="Cancel reply" className="rounded-lg p-1 hover:bg-white"><X className="h-4 w-4" aria-hidden /></button>
        </div>
      )}

      {file && preview && (
        <div className="mb-2 flex items-center gap-3 rounded-2xl bg-white p-2 shadow-soft">
          <img src={preview} alt="The photo you are about to send" className="h-16 w-16 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold">{file.name}</p>
            <p className="text-xs font-semibold text-ink-soft">{(file.size / 1024 / 1024).toFixed(1)} MB. Big photos are resized for you.</p>
          </div>
          <button type="button" onClick={() => setFile(null)} aria-label="Remove photo" className="rounded-xl p-2 text-ink-soft hover:bg-danger-soft hover:text-danger-deep"><X className="h-4 w-4" aria-hidden /></button>
        </div>
      )}

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input ref={fileInput} id="note-photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" tabIndex={-1} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" onClick={() => fileInput.current?.click()} aria-label="Attach a photo" title="Attach a photo" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-primary-100 bg-white text-primary-600 shadow-soft hover:bg-primary-50">
          <ImagePlus className="h-5 w-5" aria-hidden />
        </button>
        <button type="button" onClick={() => setIdeas((v) => !v)} aria-pressed={ideas} aria-label="Note ideas" title="Note ideas" className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-full border shadow-soft', ideas ? 'border-primary-500 bg-primary-600 text-white' : 'border-primary-100 bg-white text-primary-600 hover:bg-primary-50')}>
          <Sparkles className="h-5 w-5" aria-hidden />
        </button>
        <label className="sr-only" htmlFor="note-text">Write a love note</label>
        <textarea
          id="note-text"
          ref={box}
          rows={1}
          maxLength={NOTE_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          onPaste={(e) => {
            const img = imageFrom(e.clipboardData?.files)
            if (img) {
              e.preventDefault()
              pick(img)
            }
          }}
          placeholder={file ? 'Add a caption (optional)…' : 'Write something sweet, or a whole letter.'}
          className="max-h-64 min-h-12 min-w-0 flex-1 resize-none rounded-3xl border border-primary-100 bg-white px-4 py-3 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
        />
        <Button type="submit" variant="love" className="!h-12 !w-12 !rounded-full !p-0" loading={sending} disabled={!canSend} aria-label="Send note">
          {!sending && <Send className="h-5 w-5" aria-hidden />}
        </Button>
      </form>
      {text.length > 1000 && (
        <p className={`mt-1 text-right text-xs font-semibold ${text.length >= NOTE_MAX ? 'text-danger-deep' : 'text-ink-soft'}`} aria-live="polite">
          {text.length.toLocaleString()}/{NOTE_MAX.toLocaleString()}
        </p>
      )}
      <p className="mt-1 hidden px-2 text-[0.7rem] font-semibold text-ink-soft sm:block">Enter sends, Shift+Enter adds a new line. You can also paste or drop a photo here.</p>
    </div>
  )
}
