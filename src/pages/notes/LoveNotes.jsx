import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CheckCheck, Mail, Send, SmilePlus, Star, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import RequireCouple from '@/components/couple/RequireCouple'
import Button from '@/components/common/Button'
import Avatar from '@/components/common/Avatar'
import { EmptyState, Skeleton } from '@/components/common/Display'
import { ConfirmDialog } from '@/components/common/Modal'
import { NOTE_REACTIONS, NOTE_TEMPLATES } from '@/data/loveNoteTemplates'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'
import { supabase } from '@/services/supabase/client'
import { deleteNote, fetchNotes, markNotesRead, reactToNote, sendNote, toggleNoteFavorite } from '@/services/couples/activityService'
import { dayjs, formatTime } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

const NOTE_MAX = 5000                           // matches the database limit (migration 11)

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
  const [notes, setNotes] = useState(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [onlyFav, setOnlyFav] = useState(false)
  const [picker, setPicker] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const bottom = useRef(null)
  const box = useRef(null)

  const load = useCallback(async () => {
    try {
      const rows = await fetchNotes(couple.id)
      setNotes(rows)
      if (rows.some((n) => n.sender_id !== user.id && !n.read_at)) markNotesRead().catch(() => {})
    } catch (e) {
      toast.error(friendlyError(e))
      setNotes((n) => n ?? [])
    }
  }, [couple.id, user.id, toast])

  useEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 256)}px`
  }, [text])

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

  useEffect(() => {
    if (!onlyFav) bottom.current?.scrollIntoView({ block: 'end' })
  }, [notes?.length, onlyFav])

  const send = async (body) => {
    const value = (body ?? text).trim()
    if (!value) return
    setSending(true)
    try {
      await sendNote(value)
      setText('')
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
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

  const visible = (notes ?? []).filter((n) => !onlyFav || n.is_favorite)
  let lastDay = null

  return (
    <div className="mx-auto flex max-w-2xl flex-col">
      <header className="mb-4 flex items-center gap-3 rounded-3xl border border-primary-100/70 bg-white p-4 shadow-soft">
        <Link to="/profile/partner" aria-label={`View ${shownName(partner)}'s profile`} className="shrink-0 rounded-full transition-transform hover:scale-105">
          <Avatar name={shownName(partner)} src={partner?.avatar_url} size="md" online={partnerOnline} className="sm:hidden" />
          <Avatar name={shownName(partner)} src={partner?.avatar_url} size="lg" online={partnerOnline} className="hidden sm:inline-flex" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 whitespace-nowrap text-2xl leading-tight"><Mail className="h-5 w-5 text-primary-600" aria-hidden /> Love notes</h1>
          <p className="line-clamp-1 text-sm text-ink-soft">
            {partner ? `A private little inbox with ${shownName(partner)}` : 'A private little inbox for the two of you'}
          </p>
          {notes && notes.length > 0 && (
            <p className="mt-0.5 text-xs font-bold text-primary-700">
              {notes.length} note{notes.length === 1 ? '' : 's'} · {notes.filter((n) => n.is_favorite).length} favorite{notes.filter((n) => n.is_favorite).length === 1 ? '' : 's'}
            </p>
          )}
        </div>
        <Button variant={onlyFav ? 'primary' : 'secondary'} size="sm" icon={Star} aria-pressed={onlyFav} aria-label="Favorites" onClick={() => setOnlyFav((v) => !v)} className="shrink-0">
          <span className="hidden sm:inline">Favorites</span>
        </Button>
      </header>

      <div className="min-h-[40dvh] space-y-3 rounded-4xl bg-white/70 p-4 shadow-soft" aria-live="polite" aria-label="Messages">
        {notes === null ? (
          <Skeleton className="h-40 w-full" />
        ) : visible.length === 0 ? (
          <EmptyState emoji="💌" title={onlyFav ? 'No favorite notes yet' : 'No notes yet'} description={onlyFav ? 'Tap the star on a note to save it.' : 'Send the first sweet message. Try a quick one below.'} className="border-0 bg-transparent" />
        ) : (
          visible.map((n) => {
            const mine = n.sender_id === user.id
            const header = dayLabel(n.created_at)
            const showDay = header !== lastDay
            lastDay = header
            const reactions = Object.entries(n.reactions || {})
            return (
              <div key={n.id}>
                {showDay && <p className="my-4 flex items-center gap-3 text-center text-xs font-bold text-ink-soft before:h-px before:flex-1 before:bg-primary-100 after:h-px after:flex-1 after:bg-primary-100"><span className="rounded-full bg-white px-3 py-1 shadow-soft">{header}</span></p>}
                <div className={cn('group flex flex-col', mine ? 'items-end' : 'items-start')}>
                  <div className={cn('relative max-w-[85%] rounded-3xl px-4 py-2.5 shadow-soft', mine ? 'rounded-br-lg bg-gradient-to-br from-primary-600 to-primary-700 text-white' : 'rounded-bl-lg border border-primary-100 bg-white')}>
                    <p className="whitespace-pre-wrap break-words font-semibold leading-relaxed">{n.body}</p>
                    {reactions.length > 0 && (
                      <span className="absolute -bottom-3 right-3 flex gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-sm shadow-soft">
                        {reactions.map(([uid, e]) => <span key={uid} title={uid === user.id ? 'You reacted' : 'Reacted'}>{e}</span>)}
                      </span>
                    )}
                  </div>
                  <div className={cn('mt-1.5 flex items-center gap-1 text-xs font-semibold text-ink-soft', mine ? 'flex-row-reverse' : '')}>
                    <span>{formatTime(n.created_at)}</span>
                    {mine && (n.read_at ? <span className="inline-flex items-center gap-0.5 text-success-deep"><CheckCheck className="h-3.5 w-3.5" aria-hidden />Seen</span> : <span className="inline-flex items-center gap-0.5"><Check className="h-3.5 w-3.5" aria-hidden />Sent</span>)}
                    <span className={cn('flex items-center gap-0.5 transition-opacity', !n.is_favorite && 'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100', mine && 'flex-row-reverse')}>
                      <button onClick={() => act(() => toggleNoteFavorite(n.id))} aria-pressed={n.is_favorite} aria-label={n.is_favorite ? 'Remove from favorites' : 'Add to favorites'} className={cn('rounded-lg p-1 hover:bg-primary-50', n.is_favorite && 'sm:opacity-100')}>
                        <Star className={cn('h-4 w-4', n.is_favorite && 'fill-warning text-warning')} />
                      </button>
                      <button onClick={() => setPicker(picker === n.id ? null : n.id)} aria-label="React" aria-expanded={picker === n.id} className="rounded-lg p-1 hover:bg-primary-50">
                        <SmilePlus className="h-4 w-4" />
                      </button>
                      {mine && (
                        <button onClick={() => setToDelete(n)} aria-label="Delete note" className="rounded-lg p-1 hover:bg-danger-soft hover:text-danger-deep">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </span>
                  </div>
                  {picker === n.id && (
                    <div className="mt-1 flex gap-1 rounded-full bg-white p-1 shadow-card" role="group" aria-label="Choose a reaction">
                      {NOTE_REACTIONS.map((e) => (
                        <button
                          key={e}
                          className="h-9 w-9 rounded-full text-lg hover:bg-primary-50"
                          onClick={() => {
                            setPicker(null)
                            act(() => reactToNote(n.id, n.reactions?.[user.id] === e ? null : e))
                          }}
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })
        )}
        <div ref={bottom} />
      </div>

      {/* Composer stays reachable while you scroll a long conversation (above the phone nav) */}
      <div className="sticky bottom-[4.75rem] z-20 -mx-2 mt-2 rounded-3xl bg-canvas/90 px-2 pb-1 pt-1 backdrop-blur md:bottom-3">
      <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Quick messages">
        {NOTE_TEMPLATES.map((t) => (
          <button key={t} onClick={() => setText(t)} className="shrink-0 rounded-full border border-primary-200 bg-white px-3.5 py-2 text-xs font-bold text-primary-700 hover:bg-primary-50">
            {t}
          </button>
        ))}
      </div>

      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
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
              send()
            }
          }}
          placeholder="Write something sweet, or a whole letter. Shift+Enter adds a new line."
          className="max-h-64 min-h-12 flex-1 resize-none rounded-3xl border border-primary-100 bg-white px-4 py-3 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
        />
        <Button type="submit" variant="love" className="!h-12 !w-12 !rounded-full !p-0" loading={sending} disabled={!text.trim()} aria-label="Send note">
          {!sending && <Send className="h-5 w-5" aria-hidden />}
        </Button>
      </form>
      {text.length > 1000 && (
        <p className={`mt-1 text-right text-xs font-semibold ${text.length >= NOTE_MAX ? 'text-danger-deep' : 'text-ink-soft'}`} aria-live="polite">
          {text.length.toLocaleString()}/{NOTE_MAX.toLocaleString()}
        </p>
      )}
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        title="Delete this note?"
        description="It will be removed for both of you."
        confirmLabel="Delete"
        onConfirm={async () => {
          await act(() => deleteNote(toDelete.id))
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
