import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CalendarHeart, Gamepad2, Image as ImageIcon, Mail, MessageCircleQuestion, Pencil, Target, Unlink, Users } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import { Card } from '@/components/common/Display'
import { ConfirmDialog } from '@/components/common/Modal'
import BucketList from '@/components/couple/BucketList'
import CoupleHero from '@/components/couple/CoupleHero'
import DateIdeaCard from '@/components/couple/DateIdeaCard'
import EditSpaceModal from '@/components/couple/EditSpaceModal'
import JourneyCard from '@/components/couple/JourneyCard'
import TogetherStats from '@/components/couple/TogetherStats'
import { shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useBucketList } from '@/hooks/useBucketList'
import { fetchStreak } from '@/services/couples/activityService'
import { fetchCoupleStats } from '@/services/games/gameService'
import { eraseAllMemoryFiles } from '@/services/storage/memoryService'
import { formatDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'

const SHORTCUTS = [
  [MessageCircleQuestion, 'Daily', '/daily'], [Mail, 'Notes', '/notes'], [ImageIcon, 'Memories', '/memories'],
  [CalendarHeart, 'Calendar', '/calendar'], [Target, 'Challenges', '/challenges'], [Gamepad2, 'Play', '/games'],
]

function Detail({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <dt className="text-sm font-bold text-ink-soft">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-extrabold">{children}</dd>
    </div>
  )
}

/** The connected couple space: banner, numbers, shared bucket list, journey, a date idea, members and management. */
export default function ConnectedSpace() {
  const { couple, partner, me, partnerOnline, unlink } = useCouple()
  const toast = useToast()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const [editing, setEditing] = useState(hash === '#edit')
  const [confirm, setConfirm] = useState(false)
  const [erase, setErase] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (hash === '#edit') setEditing(true)
  }, [hash])

  const stats = useAsync(fetchCoupleStats, [couple.id])
  const streak = useAsync(fetchStreak, [couple.id])
  const bucket = useBucketList(couple.id)
  const partnerName = shownName(partner)
  const nameOf = (id) => (id === me.id ? 'you' : id === partner.id ? partnerName : 'someone')
  const listed = useMemo(() => new Set(bucket.items.map((i) => i.title.toLowerCase())), [bucket.items])

  const doUnlink = async () => {
    setBusy(true)
    try {
      if (erase) await eraseAllMemoryFiles(couple.id)
      await unlink(erase)
      toast.success('You are unlinked. Your personal account is unchanged.')
      setConfirm(false)
      navigate('/pair')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <CoupleHero couple={couple} me={me} partner={partner} partnerOnline={partnerOnline} onEdit={() => setEditing(true)} />

      <nav aria-label="Shared space shortcuts" className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {SHORTCUTS.map(([Icon, label, to]) => (
          <Link key={to} to={to} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 text-center text-xs font-extrabold text-ink shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-600"><Icon className="h-5 w-5" aria-hidden /></span>
            {label}
          </Link>
        ))}
      </nav>

      <TogetherStats couple={couple} stats={stats.data} streak={streak.data} partnerName={partnerName} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {bucket.available && <BucketList bucket={bucket} nameOf={nameOf} />}
          <JourneyCard anniversary={couple.anniversary} />
        </div>

        <aside className="min-w-0 space-y-6" aria-label="About your space">
          <DateIdeaCard onAdd={bucket.available ? bucket.add : null} listed={listed} />

          <Card aria-label="Members">
            <h2 className="flex items-center gap-2 text-lg"><Users className="h-5 w-5 text-primary-600" aria-hidden /> Members</h2>
            <ul className="mt-3 space-y-2">
              {[me, partner].map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
                  <Avatar name={shownName(m)} src={m.avatar_url} size="md" online={m.id === me.id ? true : partnerOnline} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-extrabold">{shownName(m)}{m.id === me.id && <span className="ml-1 text-xs font-bold text-ink-soft">(you)</span>}</p>
                    <p className="text-xs font-semibold text-ink-soft">{m.role === 'owner' ? 'Created the space' : 'Joined by invitation'}{m.joined_at ? ` · ${formatDate(m.joined_at, 'MMM D, YYYY')}` : ''}</p>
                  </div>
                  <Link to={m.id === me.id ? '/profile' : '/profile/partner'} className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold text-primary-700 hover:bg-white">View profile</Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card aria-label="Couple details">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg">Couple details</h2>
              <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
            </div>
            <dl className="mt-1 divide-y divide-primary-100">
              <Detail label="Name">{couple.name}</Detail>
              <Detail label="Together since">{couple.anniversary ? formatDate(couple.anniversary, 'MMM D, YYYY') : <button className="font-extrabold text-primary-700 underline" onClick={() => setEditing(true)}>Add the date</button>}</Detail>
              <Detail label="Space created">{formatDate(couple.created_at, 'MMM D, YYYY')}</Detail>
            </dl>
          </Card>

          <Card className="border-danger/20 bg-gradient-to-br from-danger-soft/30 to-white">
            <h2 className="text-lg">Unlink</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Ends the connection for both of you. Your accounts and personal settings stay exactly as they are. You choose whether to erase shared data.
            </p>
            <Button className="mt-4" variant="dangerSoft" icon={Unlink} onClick={() => setConfirm(true)}>
              Unlink from {partnerName}
            </Button>
          </Card>
        </aside>
      </div>

      <EditSpaceModal open={editing} onClose={() => setEditing(false)} />

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doUnlink}
        loading={busy}
        danger
        title={`Unlink from ${partnerName}?`}
        description="Shared games, notes and memories will no longer be accessible to either of you unless you reconnect."
        confirmLabel="Yes, unlink"
      >
        <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl bg-danger-soft/60 p-3 text-sm">
          <input type="checkbox" checked={erase} onChange={(e) => setErase(e.target.checked)} className="mt-0.5 h-5 w-5 rounded border-danger/40 text-danger focus:ring-danger/30" />
          <span>
            <strong>Also permanently erase</strong> our shared love notes, memories (photos), daily answers, challenge history, bucket list and custom questions. This can't be undone.
          </span>
        </label>
      </ConfirmDialog>
    </div>
  )
}
