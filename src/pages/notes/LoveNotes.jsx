import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowDown, Mail, Search, X } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { EmptyState, Skeleton } from '@/components/common/Display'
import { ConfirmDialog } from '@/components/common/Modal'
import NoteBubble from '@/components/notes/NoteBubble'
import NotesComposer from '@/components/notes/NotesComposer'
import PhotoLightbox from '@/components/notes/PhotoLightbox'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useNoteImages } from '@/hooks/useNoteImages'
import { useDocumentTitle } from '@/hooks/useMisc'
import { supabase } from '@/services/supabase/client'
import { deleteNote, fetchNotes, markNotesRead, reactToNote, sendNote, toggleNoteFavorite } from '@/services/couples/activityService'
import { removeNoteImage, uploadNoteImage } from '@/services/storage/noteImageService'
import { dayjs } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

const PAGE = 100

function dayLabel(d) {
  const x = dayjs(d)
  if (x.isSame(dayjs(), 'day')) return 'Today'
  if (x.isSame(dayjs().subtract(1, 'day'), 'day')) return 'Yesterday'
  return x.format('MMM D, YYYY')
}

function NotesContent() {
  useDocumentTitle('Love notes')
  const { user } = useAuth()
  const { couple, partner, partnerOnline } = useCouple()
  const toast = useToast()
  const prefill = useLocation().state?.prefill ?? ''          // e.g. from the daily question: "talk about it in a note"
  const [notes, setNotes] = useState(null)
  const [limit, setLimit] = useState(PAGE)
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [picker, setPicker] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [replyTo, setReplyTo] = useState(null)
  const [sending, setSending] = useState(false)
  const [viewer, setViewer] = useState(null)               // index into the photo list
  const [newFromId, setNewFromId] = useState(null)         // first note that arrived while you were away
  const [highlight, setHighlight] = useState(null)
  const [atBottom, setAtBottom] = useState(true)
  const bottom = useRef(null)
  const firstLoad = useRef(true)
  const stickRef = useRef(true)
  const loadingEarlier = useRef(false)
  const urls = useNoteImages(notes)
  const partnerName = shownName(partner)
  const nameOf = useCallback((id) => (id === user.id ? 'You' : partnerName), [user.id, partnerName])

  const load = useCallback(async () => {
    try {
      const rows = await fetchNotes(couple.id, limit)
      if (firstLoad.current) {
        firstLoad.current = false
        const firstNew = rows.find((n) => n.sender_id !== user.id && !n.read_at)
        if (firstNew) setNewFromId(firstNew.id)
      }
      setNotes(rows)
      if (rows.some((n) => n.sender_id !== user.id && !n.read_at)) markNotesRead().catch(() => {})
    } catch (e) {
      toast.error(friendlyError(e))
      setNotes((n) => n ?? [])
    }
  }, [couple.id, user.id, limit, toast])

  useEffect(() => {
    load()
    const ch = supabase
      .channel(`notes:${couple.id}`)
      .on('postgres_changes', { event: '*', schema: 'pairplay', table: 'love_notes', filter: `couple_id=eq.${couple.id}` }, () => load())
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [couple.id, load])

  // follow the conversation to the newest note, unless you scrolled up to read or just asked for older ones
  useEffect(() => {
    if (loadingEarlier.current) {
      loadingEarlier.current = false
      return
    }
    if (tab !== 'photos' && stickRef.current) bottom.current?.scrollIntoView({ block: 'end' })
  }, [notes?.length, tab])

  useEffect(() => {
    const el = bottom.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([entry]) => {
      stickRef.current = entry.isIntersecting
      setAtBottom(entry.isIntersecting)
    }, { rootMargin: '0px 0px 160px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [tab, notes === null])

  const byId = useMemo(() => Object.fromEntries((notes ?? []).map((n) => [n.id, n])), [notes])
  const photoNotes = useMemo(() => (notes ?? []).filter((n) => n.image_path), [notes])
  const favCount = (notes ?? []).filter((n) => n.is_favorite).length
  const mineCount = (notes ?? []).filter((n) => n.sender_id === user.id).length

  const q = query.trim().toLowerCase()
  const visible = (notes ?? []).filter((n) => (tab === 'favorites' ? n.is_favorite : tab === 'photos' ? n.image_path : true) && (!q || n.body.toLowerCase().includes(q)))

  const viewerItems = useMemo(() => photoNotes.filter((n) => urls[n.image_path]).map((n) => ({ id: n.id, url: urls[n.image_path], body: n.body, sender_id: n.sender_id, created_at: n.created_at })), [photoNotes, urls])
  const openPhoto = (note) => {
    const i = viewerItems.findIndex((v) => v.id === note.id)
    if (i >= 0) setViewer(i)
  }

  const send = async ({ body, file }) => {
    setSending(true)
    let path = null
    try {
      if (file) path = await uploadNoteImage(couple.id, file)
      await sendNote({ body, imagePath: path, replyTo: replyTo?.id })
      setReplyTo(null)
      stickRef.current = true
      if (tab === 'photos' && !file) setTab('all')
      await load()
      return true
    } catch (e) {
      if (path) removeNoteImage(path)                                // don't leave an orphan file behind
      toast.error(friendlyError(e, e.message))
      return false
    } finally {
      setSending(false)
    }
  }

  const act = async (fn) => {
    try {
      await fn()
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const jumpTo = (id) => {
    setQuery('')
    setSearching(false)
    setTab('all')
    stickRef.current = false
    setTimeout(() => {
      document.getElementById(`note-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setHighlight(id)
      setTimeout(() => setHighlight(null), 1800)
    }, 60)
  }

  const copy = async (note) => {
    try {
      await navigator.clipboard.writeText(note.body)
      toast.success('Copied.')
    } catch {
      toast.error("Couldn't copy. Select the text instead.")
    }
  }

  const tabs = [
    ['all', 'All', notes?.length ?? 0],
    ['photos', 'Photos', photoNotes.length],
    ['favorites', 'Favorites', favCount],
  ]
  let lastDay = null

  return (
    <div className="mx-auto flex max-w-2xl flex-col">
      <header className="mb-3 rounded-3xl border border-primary-100/70 bg-white p-4 shadow-soft">
        <div className="flex items-center gap-3">
          <Link to="/profile/partner" aria-label={`View ${partnerName}'s profile`} className="shrink-0 rounded-full transition-transform hover:scale-105">
            <Avatar name={partnerName} src={partner?.avatar_url} size="md" online={partnerOnline} className="sm:hidden" />
            <Avatar name={partnerName} src={partner?.avatar_url} size="lg" online={partnerOnline} className="hidden sm:inline-flex" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 whitespace-nowrap text-2xl leading-tight"><Mail className="h-5 w-5 text-primary-600" aria-hidden /> Love notes</h1>
            <p className="line-clamp-1 text-sm text-ink-soft">A private little inbox with {partnerName}</p>
          </div>
          <Button variant={searching ? 'primary' : 'secondary'} size="sm" icon={Search} aria-pressed={searching} aria-label="Search notes" onClick={() => { setSearching((v) => !v); if (searching) setQuery('') }} className="shrink-0">
            <span className="hidden sm:inline">Search</span>
          </Button>
        </div>
        {notes && notes.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2 text-xs font-bold" aria-label="Notes in numbers">
            <li className="rounded-full bg-primary-50 px-3 py-1 text-primary-700">{notes.length} note{notes.length === 1 ? '' : 's'}</li>
            <li className="rounded-full bg-canvas px-3 py-1 text-ink-soft">You {mineCount} · {partnerName} {notes.length - mineCount}</li>
            {photoNotes.length > 0 && <li className="rounded-full bg-blush-50 px-3 py-1 text-blush-700">{photoNotes.length} photo{photoNotes.length === 1 ? '' : 's'}</li>}
            {favCount > 0 && <li className="rounded-full bg-warning-soft px-3 py-1 text-warning-deep">{favCount} favorite{favCount === 1 ? '' : 's'}</li>}
          </ul>
        )}
        {searching && (
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your notes…"
              aria-label="Search notes"
              className="min-h-11 w-full rounded-2xl border border-primary-100 bg-white pl-11 pr-10 text-[0.95rem] focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
            />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-soft hover:bg-primary-50"><X className="h-4 w-4" aria-hidden /></button>}
          </div>
        )}
      </header>

      <div role="tablist" aria-label="Filter notes" className="mb-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-primary-50 p-1">
        {tabs.map(([key, label, count]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={cn('rounded-xl px-3 py-2 text-sm font-extrabold transition-colors', tab === key ? 'bg-white text-primary-700 shadow-soft' : 'text-ink-soft hover:bg-white/60')}>
            {label} <span className="text-xs font-bold opacity-70">{count}</span>
          </button>
        ))}
      </div>
      {q && <p className="mb-2 px-1 text-sm font-semibold text-ink-soft" role="status">{visible.length} note{visible.length === 1 ? '' : 's'} match "{query.trim()}"</p>}

      <div className="min-h-[40dvh] rounded-4xl bg-white/70 p-4 shadow-soft" aria-live="polite" aria-label="Messages">
        {notes === null ? (
          <Skeleton className="h-40 w-full" />
        ) : visible.length === 0 ? (
          <EmptyState
            emoji={tab === 'photos' ? '📷' : q ? '🔎' : '💌'}
            title={q ? 'No notes match' : tab === 'favorites' ? 'No favorite notes yet' : tab === 'photos' ? 'No photos yet' : 'No notes yet'}
            description={q ? 'Try a different word.' : tab === 'favorites' ? 'Tap the star on a note to save it.' : tab === 'photos' ? 'Tap the picture button below to send your first photo.' : 'Send the first sweet message. Tap the sparkles for ideas.'}
            className="border-0 bg-transparent"
          />
        ) : tab === 'photos' && !q ? (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Photos">
            {visible.map((n) => (
              <li key={n.id} className="relative overflow-hidden rounded-2xl bg-primary-50">
                {urls[n.image_path] ? (
                  <button type="button" onClick={() => openPhoto(n)} aria-label={`Open photo from ${nameOf(n.sender_id)}`} className="block aspect-square w-full">
                    <img src={urls[n.image_path]} alt={n.body ? `Photo: ${n.body}` : 'Photo'} loading="lazy" className="h-full w-full object-cover transition-transform hover:scale-105" />
                  </button>
                ) : (
                  <div className="aspect-square w-full animate-pulse bg-primary-100" role="img" aria-label="Loading photo" />
                )}
                <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-2 pb-1.5 pt-6 text-[0.7rem] font-bold text-white">
                  {nameOf(n.sender_id)} · {dayjs(n.created_at).format('MMM D')}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-3">
            {notes.length >= limit && !q && tab === 'all' && (
              <div className="text-center">
                <Button variant="secondary" size="sm" onClick={() => { loadingEarlier.current = true; setLimit((l) => l + PAGE) }}>Load earlier notes</Button>
              </div>
            )}
            {visible.map((n) => {
              const mine = n.sender_id === user.id
              const header = dayLabel(n.created_at)
              const showDay = header !== lastDay
              lastDay = header
              const quoted = n.reply_to ? byId[n.reply_to] : null
              return (
                <div key={n.id}>
                  {showDay && <p className="my-4 flex items-center gap-3 text-center text-xs font-bold text-ink-soft before:h-px before:flex-1 before:bg-primary-100 after:h-px after:flex-1 after:bg-primary-100"><span className="rounded-full bg-white px-3 py-1 shadow-soft">{header}</span></p>}
                  {n.id === newFromId && !q && tab === 'all' && <p className="my-3 flex items-center gap-3 text-xs font-extrabold uppercase tracking-wider text-blush-600 before:h-px before:flex-1 before:bg-blush-200 after:h-px after:flex-1 after:bg-blush-200"><span>New</span></p>}
                  <NoteBubble
                    note={n}
                    mine={mine}
                    userId={user.id}
                    url={n.image_path ? urls[n.image_path] : null}
                    quoted={quoted}
                    quotedName={quoted ? nameOf(quoted.sender_id) : ''}
                    highlighted={highlight === n.id}
                    pickerOpen={picker === n.id}
                    onPickerToggle={() => setPicker(picker === n.id ? null : n.id)}
                    onOpenPhoto={() => openPhoto(n)}
                    onFavorite={() => act(() => toggleNoteFavorite(n.id))}
                    onReact={(emoji) => { setPicker(null); act(() => reactToNote(n.id, emoji)) }}
                    onReply={() => setReplyTo(n)}
                    onCopy={() => copy(n)}
                    onDelete={() => setToDelete(n)}
                    onJumpTo={jumpTo}
                  />
                </div>
              )
            })}
          </div>
        )}
        <div ref={bottom} />
      </div>

      {!atBottom && tab !== 'photos' && notes?.length > 5 && (
        <button
          type="button"
          onClick={() => { stickRef.current = true; bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }}
          aria-label="Jump to the latest note"
          className="fixed bottom-48 right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary-700 shadow-card hover:bg-primary-50 md:bottom-40"
        >
          <ArrowDown className="h-5 w-5" aria-hidden />
        </button>
      )}

      {/* The composer stays reachable while you scroll a long conversation (above the phone nav) */}
      <div className="sticky bottom-[4.75rem] z-20 -mx-2 mt-2 rounded-3xl bg-canvas/90 px-2 pb-1 pt-2 backdrop-blur md:bottom-3">
        <NotesComposer onSend={send} sending={sending} replying={replyTo} replyingName={replyTo ? nameOf(replyTo.sender_id) : ''} onCancelReply={() => setReplyTo(null)} initialText={prefill} />
      </div>

      {viewer !== null && viewerItems[viewer] && (
        <PhotoLightbox items={viewerItems} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} nameOf={nameOf} />
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        title={toDelete?.image_path ? 'Delete this photo note?' : 'Delete this note?'}
        description="It will be removed for both of you."
        confirmLabel="Delete"
        onConfirm={async () => {
          const target = toDelete
          try {
            await deleteNote(target.id)
            if (target.image_path) removeNoteImage(target.image_path)        // only once the note itself is gone
          } catch (e) {
            toast.error(friendlyError(e))
          }
          await load()
          setToDelete(null)
        }}
      />
    </div>
  )
}

export default function LoveNotes() {
  return (
    <RequireCouple feature="Love notes">
      <NotesContent />
    </RequireCouple>
  )
}
