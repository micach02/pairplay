import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { MessageCircle, Send, X } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import { useToast } from '@/contexts/ToastContext'
import { friendlyError } from '@/utils/errors'
import { formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

const QUICK = ['Good luck! 🍀', 'Your turn! 👉', 'Haha 😂', 'Take your time ☕', 'Love you ❤️', 'One more round? 🎮']
const MAX = 500

/** The on-screen keyboard can cover a bottom sheet on phones: follow the visual viewport so the input stays visible. */
function useKeyboardInset(active) {
  const [inset, setInset] = useState({ bottom: 0, height: null })
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return undefined
    const update = () => setInset({ bottom: Math.max(0, window.innerHeight - vv.height - vv.offsetTop), height: vv.height })
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [active])
  return inset
}

/**
 * In-game chat between the two players: a floating button (with an unread badge and a short preview of the latest message)
 * that opens a bottom sheet. Plain text only; messages are stored by the server and vanish with the room.
 */
/** The chat button for the room's top bar, with the unread badge. */
export function ChatButton({ unread, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={unread ? `Open chat, ${unread} new message${unread === 1 ? '' : 's'}` : 'Open chat'}
      className="relative flex h-9 w-9 items-center justify-center rounded-xl text-primary-700 hover:bg-primary-50"
    >
      <MessageCircle className="h-5 w-5" aria-hidden />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-danger px-1 text-[0.65rem] font-extrabold text-white">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  )
}

export default function RoomChat({ chat, me, partner, open, onOpen, onClose }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [preview, setPreview] = useState(null)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const stick = useRef(true)
  const kb = useKeyboardInset(open)
  const partnerName = partner?.display_name || 'your partner'

  // a short preview bubble when a message arrives while the chat is closed
  const lastId = chat.lastUnread?.id
  useEffect(() => {
    if (!lastId || open) return undefined
    setPreview(chat.lastUnread)
    const t = setTimeout(() => setPreview(null), 5000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, open])
  useEffect(() => {
    if (open) setPreview(null)
  }, [open])

  // keep the newest message in view, unless the reader scrolled up
  useLayoutEffect(() => {
    const el = listRef.current
    if (open && el && stick.current) el.scrollTop = el.scrollHeight
  }, [open, chat.messages.length, kb.bottom])
  const onScroll = () => {
    const el = listRef.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  useEffect(() => {
    if (!open) return undefined
    stick.current = true
    const t = setTimeout(() => inputRef.current?.focus(), 150)
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  const send = async (body) => {
    const value = body.trim()
    if (!value || sending) return
    setSending(true)
    try {
      await chat.send(value)
      if (body === text) setText('')
      stick.current = true
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const count = text.length

  return (
    <>
      {/* short preview of a new message, under the top bar (the button itself lives in the header: see ChatButton) */}
      <div className="pointer-events-none fixed right-3 z-40 flex justify-end" style={{ top: 'calc(3.5rem + env(safe-area-inset-top, 0px) + 0.5rem)' }}>
        <AnimatePresence>
          {preview && !open && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8 }}
              onClick={onOpen}
              className="pointer-events-auto max-w-[16rem] rounded-2xl rounded-tr-md border border-primary-100 bg-white px-3 py-2 text-left text-sm font-semibold shadow-card"
              aria-label={`New message from ${partnerName}: ${preview.body}`}
            >
              <span className="block text-[0.7rem] font-extrabold uppercase tracking-wide text-primary-600">{partnerName}</span>
              <span className="line-clamp-2 break-words">{preview.body}</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {open && (
          <div className="pointer-events-none fixed inset-0 z-50" role="dialog" aria-label="Game chat" aria-modal="false">
            <motion.div className="pointer-events-auto absolute inset-0 bg-ink/30 sm:bg-transparent" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }} onClick={onClose} />
            <motion.section
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%', pointerEvents: 'none' }}      // while sliding away it must not swallow taps meant for the launcher underneath
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
              className="pointer-events-auto absolute inset-x-0 flex max-h-[80dvh] flex-col overflow-hidden rounded-t-4xl bg-white shadow-card sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96 sm:rounded-4xl"
              style={{ bottom: kb.bottom || undefined, maxHeight: kb.height ? `${Math.min(kb.height - 8, window.innerHeight * 0.8)}px` : undefined }}
            >
              <header className="flex items-center gap-3 border-b border-primary-100 px-4 py-3">
                <Avatar name={partner?.display_name} src={partner?.avatar_url} size="sm" online={partner?.online} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base leading-tight">Chat with {partnerName}</h2>
                  <p className="text-xs font-semibold text-ink-soft">Only the two of you can see this.</p>
                </div>
                <button type="button" onClick={onClose} aria-label="Close chat" className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-primary-50">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </header>

              <div ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-label="Messages" className="min-h-40 flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
                {chat.messages.length === 0 ? (
                  <div className="py-8 text-center text-sm text-ink-soft">
                    <p className="text-3xl" aria-hidden>💬</p>
                    <p className="mt-2 font-bold text-ink">Say something sweet</p>
                    <p>Cheer them on, tease them a little, or just say hi.</p>
                  </div>
                ) : (
                  chat.messages.map((m, i) => {
                    const mine = m.sender_id === me
                    const prev = chat.messages[i - 1]
                    const newGroup = !prev || prev.sender_id !== m.sender_id
                    return (
                      <div key={m.id} className={cn('flex items-end gap-2', mine ? 'justify-end' : 'justify-start', newGroup && i > 0 && 'pt-2')}>
                        {!mine && (newGroup ? <Avatar name={partner?.display_name} src={partner?.avatar_url} size="xs" /> : <span className="w-7 shrink-0" aria-hidden />)}
                        <div className={cn('max-w-[78%]', mine && 'text-right')}>
                          <p
                            className={cn(
                              'inline-block whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-left text-[0.95rem] font-semibold',
                              mine ? 'rounded-br-md bg-primary-600 text-white' : 'rounded-bl-md bg-primary-50 text-ink',
                            )}
                          >
                            {m.body}
                          </p>
                          <p className="px-1 text-[0.65rem] font-semibold text-ink-soft/80">{formatTime(m.created_at)}</p>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="border-t border-primary-100 px-3 pt-2">
                <ul className="flex gap-1.5 overflow-x-auto pb-2" aria-label="Quick replies">
                  {QUICK.map((q) => (
                    <li key={q} className="shrink-0">
                      <button type="button" onClick={() => send(q)} disabled={sending} className="rounded-full border border-primary-100 bg-white px-3 py-1.5 text-xs font-bold hover:bg-primary-50 disabled:opacity-60">
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    send(text)
                  }}
                  className="flex items-center gap-2 pb-3"
                >
                  <input
                    ref={inputRef}
                    value={text}
                    onChange={(e) => setText(e.target.value.slice(0, MAX))}
                    maxLength={MAX}
                    enterKeyHint="send"
                    autoComplete="off"
                    placeholder={`Message ${partnerName}…`}
                    aria-label="Message"
                    className="min-h-12 min-w-0 flex-1 rounded-2xl border border-primary-100 bg-white px-4 text-[1rem] focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
                  />
                  <button
                    type="submit"
                    disabled={!text.trim() || sending}
                    aria-label="Send message"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-love-gradient text-white shadow-glow transition-opacity disabled:opacity-40"
                  >
                    <Send className="h-5 w-5" aria-hidden />
                  </button>
                </form>
                {count > MAX - 100 && <p className="-mt-2 pb-2 text-right text-xs text-ink-soft">{count}/{MAX}</p>}
              </div>
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
