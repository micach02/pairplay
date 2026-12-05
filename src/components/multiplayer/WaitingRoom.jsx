import { motion } from 'framer-motion'
import { BookOpen, Check, Clock, Hourglass, ListChecks, Play, Users } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import CopyButton, { ShareButton } from '@/components/common/CopyButton'
import { Badge, Card } from '@/components/common/Display'
import { isPlayerOnline } from '@/components/multiplayer/RoomChrome'
import { GuideBody, SafetyNote } from '@/components/multiplayer/Guide'
import StickyAction from '@/components/multiplayer/StickyAction'
import { siteUrl } from '@/utils/env'
import { prettyCode, roomUrl } from '@/utils/codes'
import { cn } from '@/utils/cn'

function PlayerSlot({ player, online, isHost, me }) {
  if (!player) {
    return (
      <div className="flex min-h-24 items-center gap-4 rounded-3xl border-2 border-dashed border-primary-200 bg-white/70 p-4" aria-live="polite">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-400">
          <Hourglass className="h-6 w-6 animate-pulse" aria-hidden />
        </span>
        <div>
          <p className="font-extrabold">Waiting for your partner…</p>
          <p className="text-sm text-ink-soft">Share the link below. They'll appear here the moment they join.</p>
        </div>
      </div>
    )
  }
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex min-h-24 items-center gap-4 rounded-3xl border border-primary-100 bg-white p-4 shadow-soft">
      <Avatar name={player.display_name} src={player.avatar_url} size="lg" online={online} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg font-extrabold">
          {player.display_name} {me && <span className="text-sm font-bold text-ink-soft">(you)</span>}
        </p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {isHost && <Badge tone="purple">Host</Badge>}
          {player.is_guest && <Badge tone="gray">Same device</Badge>}
          {online === false && <Badge tone="gray">Offline</Badge>}
          {online === true && !player.is_guest && <Badge tone="green">Online</Badge>}
        </div>
      </div>
      {player.is_ready || isHost ? (
        <span className="flex items-center gap-1 rounded-full bg-success-soft px-3 py-1.5 text-sm font-extrabold text-success-deep">
          <Check className="h-4 w-4" aria-hidden /> Ready
        </span>
      ) : (
        <span className="rounded-full bg-warning-soft px-3 py-1.5 text-sm font-extrabold text-warning-deep">Not ready</span>
      )}
    </motion.div>
  )
}

export default function WaitingRoom({ d, onlineIds, actions, busy, onLeave }) {
  const { room, game, players, together, isHost, myPlayers } = d
  const url = roomUrl(siteUrl(), room.code)
  const [p1, p2] = players
  const partnerPlayer = players.find((p) => p.user_id !== room.host_id)
  const myPlayer = myPlayers[0]
  const partnerReady = together || Boolean(partnerPlayer?.is_ready)
  const canStart = isHost && players.length === 2 && partnerReady
  const timer = Number(room.settings?.timer) || 0
  const partnerName = partnerPlayer?.display_name ?? 'your partner'
  const nextStep = together
    ? 'One phone for two. Tap Start game, then follow the screen: it tells you whose turn it is.'
    : isHost
      ? players.length < 2
        ? 'Waiting for your partner to join… send them the link above.'
        : partnerReady
          ? `${partnerName} is ready. Tap Start game!`
          : `Waiting for ${partnerName} to tap "I'm ready!"…`
      : myPlayer?.is_ready
        ? 'Waiting for the host to start…'
        : "Read how to play, then tap I'm ready!"

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div className="text-center">
        <p className="text-sm font-extrabold uppercase tracking-wider text-primary-600">{together ? 'Together mode' : 'Waiting room'}</p>
        <h1 className="mt-1 text-3xl">
          <span aria-hidden>{game.theme?.emoji}</span> {game.title}
        </h1>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <Badge tone="gray" icon={ListChecks}>{room.total_rounds} {game.engine === 'truth_dare' ? 'turns' : 'rounds'}</Badge>
          {timer > 0 && <Badge tone="gray" icon={Clock}>{timer}s timer</Badge>}
          {room.settings?.category && <Badge tone="gray">{room.settings.category}</Badge>}
          {room.settings?.difficulty && <Badge tone="gray">{room.settings.difficulty}</Badge>}
        </div>
      </div>

      {!together && (
        <Card className="bg-brand-gradient text-white [&_*]:border-transparent" padded>
          <p className="text-center text-xs font-bold uppercase tracking-widest text-white/80">Room code</p>
          <p className="mt-1 text-center text-5xl font-extrabold tracking-[0.2em]" aria-label={`Room code ${room.code.split('').join(' ')}`}>
            {prettyCode(room.code)}
          </p>
          {isHost && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <CopyButton text={url} label="Copy invite link" variant="secondary" />
              <CopyButton text={room.code} label="Copy code" variant="secondary" />
              <ShareButton title="Play PairPlay with me" text={`Join my ${game.title} room 💜`} url={url} variant="secondary" />
            </div>
          )}
          <p className="mt-3 break-all text-center text-xs text-white/75">{url}</p>
        </Card>
      )}

      <SafetyNote game={game} />

      <section aria-label="Players" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg">
          <Users className="h-5 w-5 text-primary-600" aria-hidden /> Players ({players.length}/2)
        </h2>
        <PlayerSlot player={p1} online={p1 ? isPlayerOnline(p1, onlineIds, d.me) : undefined} isHost me={d.myIds.has(p1?.id) && !together} />
        <PlayerSlot player={p2} online={p2 ? isPlayerOnline(p2, onlineIds, d.me) : undefined} me={d.myIds.has(p2?.id) && !p2?.is_guest} />
      </section>

      <section aria-label="How to play" className="rounded-3xl bg-white p-4 shadow-soft sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 text-lg">
          <BookOpen className="h-5 w-5 text-primary-600" aria-hidden /> How to play
        </h2>
        <GuideBody game={game} together={together} compact />
      </section>

      <StickyAction className="space-y-2">
        <p className="rounded-2xl bg-primary-50 px-4 py-2.5 text-center text-sm font-bold text-primary-800" role="status">
          {nextStep}
        </p>
        {isHost ? (
          <Button size="lg" variant="love" full icon={Play} disabled={!canStart} loading={busy} onClick={actions.start}>
            Start game
          </Button>
        ) : (
          <Button size="lg" variant={myPlayer?.is_ready ? 'secondary' : 'love'} full icon={Check} loading={busy} onClick={() => actions.setReady(!myPlayer?.is_ready)}>
            {myPlayer?.is_ready ? "I'm ready ✓ (tap to undo)" : "I'm ready!"}
          </Button>
        )}
      </StickyAction>

      <Button variant="ghost" full onClick={onLeave} className={cn('text-ink-soft')}>
        {isHost ? 'Cancel room' : 'Leave room'}
      </Button>
    </div>
  )
}
