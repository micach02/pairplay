import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BellOff, CheckCheck, ChevronRight, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import { EmptyState, Skeleton } from '@/components/common/Display'
import Hero from '@/components/common/Hero'
import Tabs from '@/components/common/Tabs'
import { useNotifications } from '@/contexts/NotificationsContext'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'
import { dayjs, timeAgo } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

const KINDS = {
  game_invite: { icon: '🎮', tint: 'bg-primary-100' },
  love_note: { icon: '💌', tint: 'bg-blush-100' },
  daily_question: { icon: '💬', tint: 'bg-primary-50' },
  event_reminder: { icon: '📅', tint: 'bg-warning-soft' },
  milestone: { icon: '🏅', tint: 'bg-warning-soft' },
  pairing: { icon: '💞', tint: 'bg-blush-100' },
  challenge: { icon: '🎯', tint: 'bg-success-soft' },
  streak: { icon: '🔥', tint: 'bg-orange-100' },
}

/** Today / Yesterday / This week / Earlier, keeping the incoming (newest-first) order. */
function groupByDay(items) {
  const today = dayjs().startOf('day')
  const label = (iso) => {
    const d = dayjs(iso).startOf('day')
    const diff = today.diff(d, 'day')
    if (diff <= 0) return 'Today'
    if (diff === 1) return 'Yesterday'
    if (diff < 7) return 'This week'
    return 'Earlier'
  }
  const groups = []
  for (const n of items) {
    const l = label(n.created_at)
    const last = groups[groups.length - 1]
    if (last && last.label === l) last.items.push(n)
    else groups.push({ label: l, items: [n] })
  }
  return groups
}

export default function Notifications() {
  useDocumentTitle('Notifications')
  const { items, loading, unread, markRead, markAllRead, remove } = useNotifications()
  const navigate = useNavigate()
  const toast = useToast()
  const [tab, setTab] = useState('all')

  const shown = useMemo(() => (tab === 'unread' ? items.filter((n) => !n.read_at) : items), [items, tab])
  const groups = useMemo(() => groupByDay(shown), [shown])
  const readCount = items.length - unread

  const open = async (n) => {
    try {
      if (!n.read_at) await markRead(n.id)
    } catch (e) {
      toast.error(friendlyError(e))
    }
    if (n.link?.startsWith('/')) navigate(n.link)
  }

  const clearRead = async () => {
    try {
      await Promise.all(items.filter((n) => n.read_at).map((n) => remove(n.id)))
      toast.success('Cleared.')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Hero
        title="Notifications"
        subtitle={unread ? `${unread} unread` : "You're all caught up"}
        actions={
          unread > 0 && (
            <Button variant="white" size="sm" icon={CheckCheck} onClick={() => markAllRead().catch((e) => toast.error(friendlyError(e)))}>
              Mark all read
            </Button>
          )
        }
      />

      {!loading && items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs
            value={tab}
            onChange={setTab}
            label="Filter notifications"
            tabs={[{ value: 'all', label: 'All', count: items.length }, { value: 'unread', label: 'Unread', count: unread }]}
          />
          {readCount > 0 && (
            <button onClick={clearRead} className="rounded-xl px-3 py-2 text-xs font-bold text-ink-soft hover:bg-white hover:text-danger-deep">
              Clear {readCount} read
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-3xl" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="Nothing yet"
          description="Game invites, love notes, reminders and badges will show up here."
          action={<Button as={Link} to="/settings" variant="secondary">Notification settings</Button>}
        />
      ) : shown.length === 0 ? (
        <EmptyState emoji="✨" title="No unread notifications" description="You've seen everything. Nice." className="py-10" />
      ) : (
        groups.map((g) => (
          <section key={g.label} aria-label={g.label}>
            <h2 className="mb-2 px-1 text-xs font-extrabold uppercase tracking-widest text-ink-soft">{g.label}</h2>
            <ul className="space-y-2">
              {g.items.map((n) => {
                const k = KINDS[n.kind] ?? { icon: '🔔', tint: 'bg-canvas' }
                const unreadRow = !n.read_at
                return (
                  <li key={n.id} className={cn('group relative flex items-center gap-1 overflow-hidden rounded-3xl border bg-white pr-2 shadow-soft transition-shadow hover:shadow-card', unreadRow ? 'border-primary-200' : 'border-primary-100/60')}>
                    {unreadRow && <span className="absolute inset-y-0 left-0 w-1.5 bg-love-gradient" aria-hidden />}
                    <button onClick={() => open(n)} className={cn('flex min-w-0 flex-1 items-center gap-3 p-3 text-left', unreadRow && 'pl-4')}>
                      <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-2xl', k.tint)} aria-hidden>{k.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('block break-words text-sm leading-snug', unreadRow ? 'font-extrabold' : 'font-semibold')}>{n.title}</span>
                        {n.body && <span className="block break-words text-xs text-ink-soft">{n.body}</span>}
                        <span className="block text-xs font-semibold text-ink-soft/80">{timeAgo(n.created_at)}</span>
                      </span>
                      {unreadRow && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-blush-500" aria-label="Unread" />}
                      {n.link?.startsWith('/') && <ChevronRight className="h-4 w-4 shrink-0 text-ink-soft/60 transition-transform group-hover:translate-x-0.5" aria-hidden />}
                    </button>
                    <button onClick={() => remove(n.id).catch((e) => toast.error(friendlyError(e)))} aria-label="Delete notification" className="rounded-xl p-2 text-ink-soft/70 hover:bg-danger-soft hover:text-danger-deep">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
