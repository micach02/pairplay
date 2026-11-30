import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react'
import { formatDate, formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

/** Full-screen viewer for the photos in love notes: arrows or arrow keys to move, Esc to close, save to the device. */
export default function PhotoLightbox({ items, index, onIndex, onClose, nameOf }) {
  const item = items[index]
  const [saving, setSaving] = useState(false)
  const closeBtn = useRef(null)
  const latest = useRef({})
  useEffect(() => {
    latest.current = { index, count: items.length, onIndex, onClose }
  })

  useEffect(() => {
    const opener = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus()
    const onKey = (e) => {
      const { index: i, count, onIndex: go, onClose: close } = latest.current
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      } else if (e.key === 'ArrowLeft' && i > 0) go(i - 1)
      else if (e.key === 'ArrowRight' && i < count - 1) go(i + 1)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus?.()
    }
  }, [])

  if (!item) return null

  const save = async () => {
    setSaving(true)
    try {
      const blob = await (await fetch(item.url)).blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `pairplay-${item.created_at.slice(0, 10)}.${(blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch {
      window.open(item.url, '_blank', 'noopener')
    } finally {
      setSaving(false)
    }
  }

  const nav = 'absolute top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:opacity-0'

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col bg-black/90" role="dialog" aria-modal="true" aria-label="Photo from a love note">
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate font-extrabold">{nameOf(item.sender_id)}</p>
          <p className="text-xs font-semibold text-white/70">{formatDate(item.created_at, 'MMM D, YYYY')} · {formatTime(item.created_at)}{items.length > 1 ? ` · ${index + 1} of ${items.length}` : ''}</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={save} disabled={saving} aria-label="Save photo" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-50">
            <Download className="h-5 w-5" aria-hidden />
          </button>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Close photo" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/15">
            <X className="h-6 w-6" aria-hidden />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-2" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <img key={item.id} src={item.url} alt={item.body ? `Photo with the note: ${item.body}` : 'Photo from a love note'} className="max-h-full max-w-full rounded-2xl object-contain" />
        <button type="button" onClick={() => onIndex(index - 1)} disabled={index === 0} aria-label="Previous photo" className={cn(nav, 'left-3')}>
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
        <button type="button" onClick={() => onIndex(index + 1)} disabled={index === items.length - 1} aria-label="Next photo" className={cn(nav, 'right-3')}>
          <ChevronRight className="h-6 w-6" aria-hidden />
        </button>
      </div>

      {item.body && <p className="mx-auto max-h-32 max-w-2xl overflow-y-auto whitespace-pre-wrap break-words px-5 pb-5 text-center font-semibold text-white">{item.body}</p>}
    </div>,
    document.body,
  )
}
