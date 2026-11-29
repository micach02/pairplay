import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Download, FolderOpen, Heart, Pencil, Trash2, X } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import { formatDate, isoDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

const SWIPE_PX = 70

/**
 * Full-screen photo viewer: swipe or arrow keys to move between photos, heart, edit caption / date / album,
 * save to device, delete (own photos only). The list it walks is whatever the page is currently showing.
 */
export default function MemoryViewer({ items, index, onIndex, onClose, albums, userId, partnerName, onSave, onToggleFav, onDelete }) {
  const m = items[index]
  const [dir, setDir] = useState(0)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ caption: '', memory_date: '', album_id: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const closeBtn = useRef(null)

  const go = (delta) => {
    const next = index + delta
    if (next < 0 || next >= items.length) return
    setDir(delta)
    setEditing(false)
    setError('')
    onIndex(next)
  }

  // The key handler lives in a mount-only effect, so it reads the latest values through a ref
  // (same pattern as Modal: effects must not re-run, and re-focus, on every render).
  const latest = useRef({})
  useEffect(() => {
    latest.current = { go, editing, onClose, setEditing }
  })

  useEffect(() => {
    const opener = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus()
    const onKey = (e) => {
      const { go: goNow, editing: isEditing, onClose: close, setEditing: setEdit } = latest.current
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)
      if (e.key === 'Escape') {
        e.stopPropagation()
        if (isEditing) setEdit(false)
        else close()
      } else if (e.key === 'ArrowLeft' && !typing) goNow(-1)
      else if (e.key === 'ArrowRight' && !typing) goNow(1)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus?.()
    }
  }, [])

  // Warm the neighbours so swiping feels instant.
  useEffect(() => {
    for (const n of [items[index - 1], items[index + 1]]) {
      if (n?.url) new Image().src = n.url
    }
  }, [items, index])

  if (!m) return null
  const mine = m.uploaded_by === userId
  const album = albums.find((a) => a.id === m.album_id)

  const startEdit = () => {
    setDraft({ caption: m.caption ?? '', memory_date: m.memory_date, album_id: m.album_id ?? '' })
    setError('')
    setEditing(true)
  }

  const save = async (e) => {
    e.preventDefault()
    if (!draft.memory_date || draft.memory_date > isoDate()) return setError('Pick a date that is not in the future.')
    setSaving(true)
    setError('')
    try {
      await onSave(m.id, { caption: draft.caption.trim() || null, memory_date: draft.memory_date, album_id: draft.album_id || null })
      setEditing(false)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setSaving(false)
    }
  }

  const download = async () => {
    setDownloading(true)
    try {
      const blob = await (await fetch(m.url)).blob()
      const ext = (blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `pairplay-${m.memory_date}-${m.id.slice(0, 6)}.${ext}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    } catch {
      window.open(m.url, '_blank', 'noopener')                                          // blocked by CORS or offline: open the original instead
    } finally {
      setDownloading(false)
    }
  }

  const variants = {
    enter: (d) => ({ opacity: 0, x: d * 60 }),
    center: { opacity: 1, x: 0 },
    exit: (d) => ({ opacity: 0, x: d * -60 }),
  }

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[95] flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label={m.caption || 'Photo viewer'}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <p className="text-sm font-bold tabular-nums text-white/80" aria-live="polite">
          {index + 1} / {items.length}
        </p>
        <button ref={closeBtn} onClick={onClose} aria-label="Close viewer" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div key={m.id} custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.22 }} className="flex h-full w-full items-center justify-center">
            {m.url ? (
              <motion.img
                src={m.url}
                alt={m.caption || 'A shared memory'}
                draggable={false}
                drag={editing ? false : 'x'}
                dragSnapToOrigin
                dragElastic={0.3}
                onDragEnd={(_, info) => {
                  if (info.offset.x < -SWIPE_PX) go(1)
                  else if (info.offset.x > SWIPE_PX) go(-1)
                }}
                className="h-full w-full select-none rounded-2xl object-contain"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-3xl bg-white/10 text-5xl">🖼️</div>
            )}
          </motion.div>
        </AnimatePresence>

        {index > 0 && (
          <button onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 sm:flex">
            <ChevronLeft className="h-6 w-6" aria-hidden />
          </button>
        )}
        {index < items.length - 1 && (
          <button onClick={() => go(1)} aria-label="Next photo" className="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/25 sm:flex">
            <ChevronRight className="h-6 w-6" aria-hidden />
          </button>
        )}
      </div>

      <div className="max-h-[48dvh] overflow-y-auto rounded-t-4xl bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-ink">
        {editing ? (
          <form onSubmit={save} className="mx-auto max-w-xl space-y-3" noValidate>
            <Textarea label="Caption" rows={3} maxLength={500} value={draft.caption} onChange={(e) => setDraft((d) => ({ ...d, caption: e.target.value }))} placeholder="What do you remember about this moment?" />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Date" type="date" max={isoDate()} value={draft.memory_date} onChange={(e) => setDraft((d) => ({ ...d, memory_date: e.target.value }))} />
              <Select label="Album" value={draft.album_id} onChange={(e) => setDraft((d) => ({ ...d, album_id: e.target.value }))}>
                <option value="">No album</option>
                {albums.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
            {error && <p role="alert" className="text-xs font-semibold text-danger-deep">{error}</p>}
            <div className="flex gap-2">
              <Button type="submit" variant="love" loading={saving} className="flex-1">Save changes</Button>
              <Button type="button" variant="secondary" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
            </div>
          </form>
        ) : (
          <div className="mx-auto max-w-xl">
            {m.caption ? (
              <p className="whitespace-pre-wrap break-words text-lg font-bold leading-snug">{m.caption}</p>
            ) : (
              <button onClick={startEdit} className="text-left text-sm font-semibold text-primary-700 underline">Add a caption</button>
            )}
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-ink-soft">
              <span>{formatDate(m.memory_date, 'dddd, MMMM D, YYYY')}</span>
              {album && <span className="inline-flex items-center gap-1"><FolderOpen className="h-3 w-3" aria-hidden /> {album.name}</span>}
              <span>Added by {mine ? 'you' : partnerName || 'your partner'}</span>
            </p>
            {error && <p role="alert" className="mt-2 text-xs font-semibold text-danger-deep">{error}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant={m.is_favorite ? 'love' : 'soft'} icon={Heart} aria-pressed={m.is_favorite} onClick={() => onToggleFav(m)} className={cn(m.is_favorite && '[&_svg]:fill-current')}>
                {m.is_favorite ? 'Favorited' : 'Favorite'}
              </Button>
              <Button size="sm" variant="soft" icon={Pencil} onClick={startEdit}>Edit</Button>
              <Button size="sm" variant="soft" icon={Download} loading={downloading} onClick={download}>Save to device</Button>
              {mine && <Button size="sm" variant="dangerSoft" icon={Trash2} onClick={() => onDelete(m)}>Delete</Button>}
            </div>
          </div>
        )}
      </div>
    </motion.div>,
    document.body,
  )
}
