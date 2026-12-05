import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react'
import Button from '@/components/common/Button'
import { ConfirmDialog } from '@/components/common/Modal'
import { Skeleton } from '@/components/common/Display'
import WaitingRoom from '@/components/multiplayer/WaitingRoom'
import RoundStage from '@/components/multiplayer/RoundStage'
import ResultsView from '@/components/games/ResultsView'
import { ConnectionBadge, FloatingReactions, ReactionBar } from '@/components/multiplayer/RoomChrome'
import RoomChat, { ChatButton, ChatDock, ChatPanel } from '@/components/multiplayer/RoomChat'
import { HelpButton, HowToPlaySheet } from '@/components/multiplayer/Guide'
import { useRoom } from '@/hooks/useRoom'
import { useRoomChat } from '@/hooks/useRoomChat'
import { useAuth } from '@/contexts/AuthContext'
import { useDocumentTitle, useLocalStorage, useMediaQuery } from '@/hooks/useMisc'
import { useSettings } from '@/contexts/SettingsContext'
import { useToast } from '@/contexts/ToastContext'
import { joinRoom } from '@/services/multiplayer/roomService'
import { friendlyError } from '@/utils/errors'
import { normalizeCode } from '@/utils/codes'
import { cn } from '@/utils/cn'

/** Full-screen room. /room/:code resolves (and joins, if you're the invited partner) then syncs live. */
export default function GameRoom() {
  const { code } = useParams()
  const [roomId, setRoomId] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setRoomId(null)
    setError(null)
    joinRoom(normalizeCode(code))
      .then((id) => active && setRoomId(id))
      .catch((e) => active && setError(e))
    return () => {
      active = false
    }
  }, [code])

  if (error) return <RoomProblem message={friendlyError(error)} />
  if (!roomId) return <RoomSkeleton />
  return <RoomView roomId={roomId} />
}

function RoomSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-10" aria-busy="true" aria-label="Opening room">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-40 w-full rounded-4xl" />
      <Skeleton className="h-24 w-full rounded-3xl" />
    </div>
  )
}

function RoomProblem({ message, title = "Can't open this room" }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center" role="alert">
      <div className="text-5xl" aria-hidden>
        🚪
      </div>
      <h1 className="mt-3 text-2xl">{title}</h1>
      <p className="mt-2 max-w-sm text-ink-soft">{message}</p>
      <div className="mt-6 flex gap-3">
        <Button as={Link} to="/dashboard">Dashboard</Button>
        <Button as={Link} to="/games" variant="secondary">Browse games</Button>
      </div>
    </div>
  )
}

function RoomView({ roomId }) {
  const rt = useRoom(roomId)
  const { d, state, loading, fatal, connection, onlineIds, reactions } = rt
  const { user } = useAuth()
  const [chatOpen, setChatOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  // chat is for two devices: not for Together mode (one shared phone) and not once the room is closed
  const chatOn = Boolean(d) && !d.together && !['abandoned', 'expired'].includes(d.room.status)
  const chatPartner = d?.players.find((p) => p.controller_id !== d.me && !p.is_guest)
  // computers get a panel beside the game (hideable); phones and tablets a chat box docked at the bottom
  const wide = useMediaQuery('(min-width: 1024px)')
  const [panelHidden, setPanelHidden] = useLocalStorage('pp_chat_panel_hidden', false)
  const panelWanted = wide && !panelHidden && chatOn && Boolean(chatPartner)
  const chat = useRoomChat({ roomId, userId: user?.id, tick: rt.chatTick, connection, open: chatOpen || panelWanted, enabled: chatOn })
  const showChat = chatOn && chat.available && Boolean(chatPartner)
  const panelOn = showChat && panelWanted
  const dockOn = showChat && !wide
  const chatMissing = chatOn && !chat.available && Boolean(chatPartner)
  const [draft, setDraft] = useState('')
  const [dockHeight, setDockHeight] = useState(0)
  const panelInput = useRef(null)
  useEffect(() => {
    if (wide) setChatOpen(false)
  }, [wide])
  const { settings, update } = useSettings()
  const toast = useToast()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  useDocumentTitle(d?.game.title)

  if (fatal) return <RoomProblem message="You don't have access to this room." />
  if (loading || !d) return <RoomSkeleton />

  const { room, game } = d
  const status = room.status

  const exit = async (cancel) => {
    setBusy(true)
    try {
      if (cancel) await rt.actions.cancel()
      else if (status === 'waiting') await rt.actions.leave()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
      setLeaving(false)
      navigate('/dashboard')
    }
  }

  const live = status === 'in_progress'
  const hostWaiting = status === 'waiting' && d.isHost
  // the plain reaction bar only appears when no chat box already offers reactions
  const reactionBar = live && !d.together && !dockOn && !panelOn
  // how much room the bar at the bottom takes: the game's main button sits just above it
  const roomBar = dockOn ? `${dockHeight}px` : reactionBar ? '4.75rem' : '0.5rem'
  const partner = chatPartner ? { ...chatPartner, online: onlineIds.includes(chatPartner.user_id) } : null
  const openChat = () => {
    if (!wide) return setChatOpen(true)
    setPanelHidden(false)
    setTimeout(() => panelInput.current?.focus(), 60)
  }

  return (
    <div className="min-h-dvh bg-canvas" style={{ '--room-bar': roomBar }}>
      <header className="safe-top sticky top-0 z-30 border-b border-primary-100/70 bg-canvas/90 backdrop-blur">
        <div className={cn('mx-auto flex h-14 items-center justify-between gap-2 px-3 sm:px-4', panelOn ? 'max-w-6xl' : 'max-w-3xl')}>
          <button
            onClick={() => (live || hostWaiting ? setLeaving(true) : status === 'waiting' ? setLeaving(true) : navigate('/dashboard'))}
            className="flex h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-ink-soft hover:bg-primary-50"
            aria-label={live ? 'Leave game' : 'Back'}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
            <span className="hidden sm:inline">{live ? 'Leave' : 'Back'}</span>
          </button>
          <p className="min-w-0 truncate text-center text-sm font-extrabold">
            <span aria-hidden>{game.theme?.emoji}</span> {game.title}
          </p>
          <div className="flex items-center gap-1.5">
            {status !== 'completed' && <HelpButton engine={game.engine} onClick={() => setHelpOpen(true)} />}
            {showChat && <ChatButton unread={chat.unread} onClick={openChat} />}
            <button
              onClick={() => update({ sound_effects: !settings.sound_effects }).catch(() => {})}
              aria-pressed={settings.sound_effects}
              aria-label={settings.sound_effects ? 'Mute sound effects' : 'Turn on sound effects'}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-soft hover:bg-primary-50"
            >
              {settings.sound_effects ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>
            {!d.together && <ConnectionBadge status={connection} />}
          </div>
        </div>
      </header>

      <div className={cn(panelOn && 'mx-auto flex max-w-6xl items-start gap-4 px-4')}>
      <main className={cn('min-w-0 pt-6', panelOn ? 'flex-1' : 'px-4')} style={{ paddingBottom: 'max(8rem, calc(var(--room-bar) + 5rem))' }} id="main">
        {chatMissing && (
          <p role="note" className="mx-auto mb-4 max-w-2xl rounded-2xl bg-warning-soft px-4 py-2.5 text-center text-sm font-semibold text-warning-deep">
            💬 The chat box needs a one-time database update (migration 13) before it can appear.
          </p>
        )}
        {status === 'waiting' && <WaitingRoom d={d} onlineIds={onlineIds} actions={rt.actions} busy={rt.busy} onLeave={() => setLeaving(true)} />}
        {status === 'in_progress' && d.round && <RoundStage d={d} rt={rt} />}
        {status === 'in_progress' && !d.round && <RoomSkeleton />}
        {status === 'completed' && <ResultsView d={d} />}
        {(status === 'abandoned' || status === 'expired') && (
          <div className="mx-auto max-w-md rounded-4xl bg-white p-8 text-center shadow-card">
            <div className="text-5xl" aria-hidden>
              {status === 'expired' ? '⌛' : '👋'}
            </div>
            <h1 className="mt-3 text-2xl">{status === 'expired' ? 'This room expired' : 'This game was ended'}</h1>
            <p className="mt-2 text-ink-soft">{status === 'expired' ? 'Rooms close after a few hours of inactivity.' : 'The host closed the room.'}</p>
            <Button as={Link} to={`/games/${game.slug}`} className="mt-6" variant="love">
              Start a new game
            </Button>
          </div>
        )}
      </main>
      {panelOn && (
        <ChatPanel chat={chat} me={user?.id} partner={partner} draft={draft} setDraft={setDraft} inputRef={panelInput} live={live} onReact={rt.actions.react} onHide={() => setPanelHidden(true)} />
      )}
      </div>

      {reactionBar && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-primary-100 bg-white/90 py-2 backdrop-blur">
          <ReactionBar onReact={rt.actions.react} />
        </div>
      )}
      {dockOn && (
        <ChatDock chat={chat} me={user?.id} partner={partner} draft={draft} setDraft={setDraft} live={live} onReact={rt.actions.react} onExpand={() => setChatOpen(true)} onHeight={setDockHeight} />
      )}
      <FloatingReactions reactions={reactions} me={d.me} />
      {showChat && (
        <RoomChat
          chat={chat}
          me={user?.id}
          partner={partner}
          draft={draft}
          setDraft={setDraft}
          open={chatOpen}
          onOpen={openChat}
          onClose={() => setChatOpen(false)}
          preview={wide && !panelOn}
        />
      )}

      <HowToPlaySheet d={d} open={helpOpen} onClose={() => setHelpOpen(false)} />
      <ConfirmDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        loading={busy}
        danger={d.isHost && status !== 'completed'}
        title={d.isHost ? (live ? 'End this game?' : 'Cancel this room?') : 'Leave the room?'}
        description={
          d.isHost
            ? live
              ? 'This ends the game for both of you.'
              : 'The invite link will stop working.'
            : live
              ? 'You can come back any time with the same link. The game will wait for you.'
              : 'You can rejoin with the same link while the room is open.'
        }
        confirmLabel={d.isHost ? (live ? 'End game' : 'Cancel room') : 'Leave'}
        onConfirm={() => exit(d.isHost && (live || status === 'waiting'))}
      >
        {d.isHost && live && !d.together && (
          <Button variant="secondary" full className="mt-2" onClick={() => navigate('/dashboard')}>
            Just step out, keep the game open
          </Button>
        )}
      </ConfirmDialog>
      <span className="sr-only" aria-live="polite">{state?.room?.status === 'completed' ? 'Game complete' : ''}</span>
    </div>
  )
}
