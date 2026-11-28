import { Link, useNavigate } from 'react-router-dom'
import { Bell, BellOff, CheckCheck, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import { EmptyState, PageHeader, Skeleton } from '@/components/common/Display'
import { useNotifications } from '@/contexts/NotificationsContext'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'
import { timeAgo } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

const ICONS = { game_invite: '🎮', love_note: '💌', daily_question: '💬', event_reminder: '📅', milestone: '🏅', pairing: '💞', challenge: '🎯', streak: '🔥' }

export default function Notifications() {
  useDocumentTitle('Notifications')
  const { items, loading, unread, markRead, markAllRead, remove } = useNotifications()
  const navigate = useNavigate()
  const toast = useToast()

  const open = async (n) => {
    try {
      if (!n.read_at) await markRead(n.id)
    } catch (e) {
      toast.error(friendlyError(e))
    }
    if (n.link?.startsWith('/')) navigate(n.link)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        icon={Bell}
        title="Notifications"
        subtitle={unread ? `${unread} unread` : "You're all caught up"}
        actions={
          unread > 0 && (
            <Button variant="secondary" size="sm" icon={CheckCheck} onClick={() => markAllRead().catch((e) => toast.error(friendlyError(e)))}>
              Mark all read
            </Button>
          )
        }
      />
      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full rounded-3xl" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="Nothing yet"
          description="Game invites, love notes, reminders and badges will show up here."
          action={<Button as={Link} to="/settings" variant="secondary">Notification settings</Button>}
        />
      ) : (
        <ul className="space-y-2">
          {items.map((n) => (
            <li key={n.id} className={cn('flex items-center gap-3 rounded-3xl border bg-white p-3 shadow-soft', n.read_at ? 'border-primary-100/60' : 'border-primary-300 bg-primary-50/40')}>
              <button onClick={() => open(n)} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1 text-left">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-canvas text-2xl" aria-hidden>{ICONS[n.kind] ?? '🔔'}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block break-words text-sm', n.read_at ? 'font-semibold' : 'font-extrabold')}>{n.title}</span>
                  {n.body && <span className="block break-words text-xs text-ink-soft">{n.body}</span>}
                  <span className="block text-xs font-semibold text-ink-soft">{timeAgo(n.created_at)}</span>
                </span>
                {!n.read_at && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-blush-500" aria-label="Unread" />}
              </button>
              <button onClick={() => remove(n.id).catch((e) => toast.error(friendlyError(e)))} aria-label="Delete notification" className="rounded-xl p-2 text-ink-soft hover:bg-danger-soft hover:text-danger-deep">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
