import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronUp, MessageCircle, Send, X } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import { ReactionBar } from '@/components/multiplayer/RoomChrome'
import { useToast } from '@/contexts/ToastContext'
import { useLocalStorage } from '@/hooks/useMisc'
import { friendlyError } from '@/utils/errors'
import { formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

/**
 * In-game chat between the two players of a long-distance room, always at hand while you play:
 *  - computers: <ChatPanel> sits beside the game (it can be hidden);
 *  - phones and tablets: <ChatDock> is a chat box at the bottom, showing the latest messages;
 *  - <RoomChat> (the default export) is the full-height sheet it opens, and the preview shown when the panel is hidden.
 * Plain text only; messages are stored by the server and vanish with the room. The draft you are typing is shared,
 * so it follows you between the dock, the sheet and the panel.
 */
const QUICK = ['Good luck! 🍀', 'Your turn! 👉', 'Haha 😂', 'Take your time ☕', 'Love you ❤️', 'One more round? 🎮']
const MAX = 500

/** The on-screen keyboard can cover a bar at the bottom on phones: follow the visual viewport so the input stays visible. */
function useKeyboardInset(active) {
  const [inset, setInset] = useState({ bottom: 0, height: null })
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) {
      setInset({ bottom: 0, height: null })
      return undefined
    }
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

/** Send a message, clear the box if it was what you sent, and keep the cursor in it. */
function useChatSend(chat, setDraft, inputRef) {
  const toast = useToast()
  const [sending, setSending] = useState(false)
  const send = async (body) => {
    const value = body.trim()
    if (!value || sending) return false
    setSending(true)
    try {
      await chat.send(value)
      setDraft((d) => (d.trim() === value ? '' : d))
      return true
    } catch (e) {
      toast.error(friendlyError(e))
      return false
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }
  return { send, sending }
}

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

function ChatHeader({ partner, onClose, closeLabel }) {
  return (
    <header className="flex items-center gap-3 border-b border-primary-100 px-4 py-3">
      <Avatar name={partner?.display_name} src={partner?.avatar_url} size="sm" online={partner?.online} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base leading-tight">Chat with {partner?.display_name || 'your partner'}</h2>
        <p className="text-xs font-semibold text-ink-soft">Only the two of you can see this.</p>
      </div>
      <button type="button" onClick={onClose} aria-label={closeLabel} title={closeLabel} className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-soft hover:bg-primary-50">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </header>
  )
}

/** The conversation, newest at the bottom. It follows new messages unless you scrolled up to read. */
function ChatMessages({ chat, me, partner, resizeKey, className }) {
  const listRef = useRef(null)
  const stick = useRef(true)
  useLayoutEffect(() => {
    const el = listRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [chat.messages.length, resizeKey])
  const onScroll = () => {
    const el = listRef.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  return (
    <div ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-label="Messages" className={cn('min-h-0 flex-1 space-y-1.5 overflow-y-auto px-4 py-3', className)}>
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
  )
}

/** Quick replies and the message box, used by the sheet and the side panel. */
function ChatComposer({ chat, partnerName, draft, setDraft, inputRef }) {
  const { send, sending } = useChatSend(chat, setDraft, inputRef)
  return (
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
          send(draft)
        }}
        className="flex items-center gap-2 pb-3"
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, MAX))}
          maxLength={MAX}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={`Message ${partnerName}…`}
          aria-label="Message"
          className="min-h-12 min-w-0 flex-1 rounded-2xl border border-primary-100 bg-white px-4 text-[1rem] focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Send message"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-love-gradient text-white shadow-glow transition-opacity disabled:opacity-40"
        >
          <Send className="h-5 w-5" aria-hidden />
        </button>
      </form>
      {draft.length > MAX - 100 && <p className="-mt-2 pb-2 text-right text-xs text-ink-soft">{draft.length}/{MAX}</p>}
    </div>
  )
}

/** Computers: the chat beside the game, with emoji reactions while a game is running. */
export function ChatPanel({ chat, me, partner, draft, setDraft, inputRef, live, onReact, onHide }) {
  return (
    <aside aria-label="Chat panel" className="sticky top-14 flex h-[calc(100dvh-3.5rem)] w-80 shrink-0 flex-col py-4 xl:w-96">
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-4xl bg-white shadow-card">
        <ChatHeader partner={partner} onClose={onHide} closeLabel="Hide chat" />
        <ChatMessages chat={chat} me={me} partner={partner} />
        {live && (
          <div className="border-t border-primary-100 py-1.5">
            <ReactionBar compact onReact={onReact} />
          </div>
        )}
        <ChatComposer chat={chat} partnerName={partner?.display_name || 'your partner'} draft={draft} setDraft={setDraft} inputRef={inputRef} />
      </section>
    </aside>
  )
}

/**
 * Phones and tablets: a chat box docked at the bottom while you play. The two latest messages (tap them for the whole
 * conversation), a message field, and a 😊 button that shows the emoji reactions. `onHeight` reports how tall the dock
 * is, so the game's main button can sit right above it.
 */
export function ChatDock({ chat, me, partner, draft, setDraft, live, onReact, onExpand, onHeight }) {
  const dock = useRef(null)
  const input = useRef(null)
  const [focused, setFocused] = useState(false)
  const [reactions, setReactions] = useLocalStorage('pp_chat_reactions', false)
  const kb = useKeyboardInset(focused)
  const { send, sending } = useChatSend(chat, setDraft, input)
  const partnerName = partner?.display_name || 'your partner'
  const recent = chat.messages.slice(-2)

  useEffect(() => {
    const el = dock.current
    if (!el) return undefined
    const report = () => onHeight(el.offsetHeight)
    report()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report)
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      onHeight(0)
    }
  }, [onHeight])

  return (
    <div ref={dock} data-testid="chat-dock" className="safe-bottom fixed inset-x-0 z-30 border-t border-primary-100 bg-white/95 shadow-card backdrop-blur" style={{ bottom: kb.bottom }}>
      <div className="mx-auto max-w-2xl px-2">
        {recent.length > 0 && (
          <button type="button" onClick={onExpand} aria-label="Show the whole chat" className="flex w-full items-center gap-2 rounded-xl px-2 pt-1.5 text-left">
            <span className="min-w-0 flex-1" aria-live="polite">
              {recent.map((m) => (
                <span key={m.id} className="block truncate text-sm">
                  <span className={cn('font-extrabold', m.sender_id === me ? 'text-ink-soft' : 'text-primary-700')}>{m.sender_id === me ? 'You' : partnerName}: </span>
                  <span className="font-semibold">{m.body}</span>
                </span>
              ))}
            </span>
            {chat.unread > 0 && <span className="shrink-0 rounded-full bg-danger px-2 py-0.5 text-xs font-extrabold text-white">{chat.unread} new</span>}
            <ChevronUp className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden />
          </button>
        )}
        {live && reactions && (
          <div className="pt-1.5">
            <ReactionBar compact onReact={onReact} />
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send(draft)
          }}
          className="flex items-center gap-2 py-1.5"
        >
          {live && (
            <button
              type="button"
              onClick={() => setReactions((v) => !v)}
              aria-label="Reactions"
              aria-expanded={reactions}
              className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl transition-colors', reactions ? 'bg-primary-100' : 'bg-primary-50 hover:bg-primary-100')}
            >
              <span aria-hidden>😊</span>
            </button>
          )}
          <input
            ref={input}
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX))}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            maxLength={MAX}
            enterKeyHint="send"
            autoComplete="off"
            placeholder={`Message ${partnerName}…`}
            aria-label="Type a message"
            className="min-h-11 min-w-0 flex-1 rounded-2xl border border-primary-100 bg-white px-4 text-[1rem] focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send chat message"
            onMouseDown={(e) => e.preventDefault()}                       // keep the keyboard open when tapping send
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-love-gradient text-white shadow-glow transition-opacity disabled:opacity-40"
          >
            <Send className="h-5 w-5" aria-hidden />
          </button>
        </form>
      </div>
    </div>
  )
}

/** The full conversation as a bottom sheet (phones, tablets), plus a short preview of new messages when `preview` is on. */
export default function RoomChat({ chat, me, partner, draft, setDraft, open, onOpen, onClose, preview: showPreview = false }) {
  const [preview, setPreview] = useState(null)
  const inputRef = useRef(null)
  const kb = useKeyboardInset(open)
  const partnerName = partner?.display_name || 'your partner'

  const lastId = chat.lastUnread?.id
  useEffect(() => {
    if (!lastId || open || !showPreview) return undefined
    setPreview(chat.lastUnread)
    const t = setTimeout(() => setPreview(null), 5000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, open, showPreview])
  useEffect(() => {
    if (open || !showPreview) setPreview(null)
  }, [open, showPreview])

  useEffect(() => {
    if (!open) return undefined
    const t = setTimeout(() => inputRef.current?.focus(), 150)
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  return (
    <>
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
              exit={{ y: '100%', pointerEvents: 'none' }}      // while sliding away it must not swallow taps meant for what is underneath
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
              className="pointer-events-auto absolute inset-x-0 flex max-h-[80dvh] flex-col overflow-hidden rounded-t-4xl bg-white shadow-card sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96 sm:rounded-4xl"
              style={{ bottom: kb.bottom || undefined, maxHeight: kb.height ? `${Math.min(kb.height - 8, window.innerHeight * 0.8)}px` : undefined }}
            >
              <ChatHeader partner={partner} onClose={onClose} closeLabel="Close chat" />
              <ChatMessages chat={chat} me={me} partner={partner} resizeKey={kb.bottom} className="!min-h-40" />
              <ChatComposer chat={chat} partnerName={partnerName} draft={draft} setDraft={setDraft} inputRef={inputRef} />
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
