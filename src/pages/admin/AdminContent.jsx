import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Select, Textarea, Toggle } from '@/components/common/Input'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/common/Display'
import Modal, { ConfirmDialog } from '@/components/common/Modal'
import Tabs from '@/components/common/Tabs'
import { useAsync } from '@/hooks/useAsync'
import { useToast } from '@/contexts/ToastContext'
import {
  adminDeleteChallenge, adminDeleteDaily, adminListChallenges, adminListDaily, adminListReports, adminSaveChallenge, adminSaveDaily, adminSetReportStatus,
} from '@/services/admin/adminService'
import { friendlyError } from '@/utils/errors'
import { formatDate } from '@/utils/dates'

function ChallengesAdmin() {
  const toast = useToast()
  const list = useAsync(adminListChallenges, [])
  const [edit, setEdit] = useState(null)
  const [del, setDel] = useState(null)
  const save = async () => {
    try {
      await adminSaveChallenge(edit)
      setEdit(null)
      list.reload()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }
  if (list.loading) return <Skeleton className="h-48 w-full rounded-3xl" />
  if (list.error) return <ErrorState message={friendlyError(list.error)} onRetry={list.reload} />
  return (
    <div className="space-y-3">
      <Button icon={Plus} onClick={() => setEdit({ kind: 'daily', points: 10, is_active: true, title: '', description: '' })}>New challenge</Button>
      <ul className="space-y-2">
        {list.data.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 shadow-soft">
            <div className="min-w-0 flex-1">
              <p className="font-extrabold">{c.title}</p>
              <div className="mt-1 flex gap-1.5"><Badge tone="purple">{c.kind}</Badge><Badge tone="amber">{c.points} pts</Badge>{!c.is_active && <Badge tone="red">Disabled</Badge>}</div>
            </div>
            <Button size="sm" variant="secondary" onClick={async () => { await adminSaveChallenge({ ...c, is_active: !c.is_active }); list.reload() }}>{c.is_active ? 'Disable' : 'Enable'}</Button>
            <button aria-label="Edit" onClick={() => setEdit(c)} className="rounded-xl p-2 hover:bg-primary-50"><Pencil className="h-4 w-4" /></button>
            <button aria-label="Delete" onClick={() => setDel(c)} className="rounded-xl p-2 hover:bg-danger-soft"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit challenge' : 'New challenge'} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button disabled={!edit?.title?.trim() || edit.title.trim().length < 3} onClick={save}>Save</Button></>}>
        {edit && (
          <div className="space-y-3">
            <Input label="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
            <Textarea label="Description" rows={2} value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Select label="Kind" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })} options={['daily', 'weekly', 'anytime', 'monthsary', 'anniversary'].map((v) => ({ value: v, label: v }))} />
              <Input label="Points" type="number" min={0} max={100} value={edit.points} onChange={(e) => setEdit({ ...edit, points: e.target.value })} />
            </div>
            <Toggle label="Active" checked={edit.is_active} onChange={(v) => setEdit({ ...edit, is_active: v })} />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} danger title="Delete challenge?" description={del?.title} confirmLabel="Delete" onConfirm={async () => { try { await adminDeleteChallenge(del.id); setDel(null); list.reload() } catch (e) { toast.error(friendlyError(e)) } }} />
    </div>
  )
}

function DailyAdmin() {
  const toast = useToast()
  const list = useAsync(adminListDaily, [])
  const [edit, setEdit] = useState(null)
  const [del, setDel] = useState(null)
  if (list.loading) return <Skeleton className="h-48 w-full rounded-3xl" />
  if (list.error) return <ErrorState message={friendlyError(list.error)} onRetry={list.reload} />
  return (
    <div className="space-y-3">
      <Button icon={Plus} onClick={() => setEdit({ question: '', category: '', scheduled_for: '', is_active: true })}>New daily question</Button>
      <p className="text-xs text-ink-soft">Unscheduled questions rotate automatically. Set a date to pin one to that day.</p>
      <ul className="space-y-2">
        {list.data.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 shadow-soft">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{d.question}</p>
              <div className="mt-1 flex gap-1.5">{d.category && <Badge tone="gray">{d.category}</Badge>}{d.scheduled_for && <Badge tone="pink">📌 {formatDate(d.scheduled_for)}</Badge>}{!d.is_active && <Badge tone="red">Disabled</Badge>}</div>
            </div>
            <Button size="sm" variant="secondary" onClick={async () => { await adminSaveDaily({ ...d, is_active: !d.is_active }); list.reload() }}>{d.is_active ? 'Disable' : 'Enable'}</Button>
            <button aria-label="Edit" onClick={() => setEdit(d)} className="rounded-xl p-2 hover:bg-primary-50"><Pencil className="h-4 w-4" /></button>
            <button aria-label="Delete" onClick={() => setDel(d)} className="rounded-xl p-2 hover:bg-danger-soft"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit question' : 'New daily question'} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button disabled={!edit || edit.question.trim().length < 5} onClick={async () => { try { await adminSaveDaily(edit); setEdit(null); list.reload() } catch (e) { toast.error(friendlyError(e)) } }}>Save</Button></>}>
        {edit && (
          <div className="space-y-3">
            <Textarea label="Question" rows={3} maxLength={300} value={edit.question} onChange={(e) => setEdit({ ...edit, question: e.target.value })} />
            <Input label="Category" value={edit.category ?? ''} onChange={(e) => setEdit({ ...edit, category: e.target.value })} />
            <Input label="Pin to date (optional)" type="date" value={edit.scheduled_for ?? ''} onChange={(e) => setEdit({ ...edit, scheduled_for: e.target.value })} />
            <Toggle label="Active" checked={edit.is_active} onChange={(v) => setEdit({ ...edit, is_active: v })} />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={Boolean(del)} onClose={() => setDel(null)} danger title="Delete question?" description={del?.question} confirmLabel="Delete" onConfirm={async () => { try { await adminDeleteDaily(del.id); setDel(null); list.reload() } catch (e) { toast.error(friendlyError(e)) } }} />
    </div>
  )
}

function ReportsAdmin() {
  const toast = useToast()
  const list = useAsync(adminListReports, [])
  if (list.loading) return <Skeleton className="h-48 w-full rounded-3xl" />
  if (list.error) return <ErrorState message={friendlyError(list.error)} onRetry={list.reload} />
  if (!list.data.length) return <EmptyState emoji="🎉" title="No reports" description="Nothing needs your attention." />
  const set = async (id, status) => {
    try {
      await adminSetReportStatus(id, status)
      list.reload()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }
  return (
    <ul className="space-y-2">
      {list.data.map((r) => (
        <li key={r.id}>
          <Card className="!p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={r.status === 'open' ? 'amber' : r.status === 'resolved' ? 'green' : 'gray'}>{r.status}</Badge>
              <Badge tone="purple">{r.target_type}</Badge>
              <span className="text-xs font-semibold text-ink-soft">{formatDate(r.created_at)}</span>
            </div>
            <p className="mt-2 font-bold">{r.reason}</p>
            {r.details && <p className="mt-1 break-words text-sm text-ink-soft">{r.details}</p>}
            {r.target_id && <p className="mt-1 break-all text-xs text-ink-soft">Target: {r.target_id}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {['reviewing', 'resolved', 'dismissed'].map((s) => (
                <Button key={s} size="sm" variant="secondary" disabled={r.status === s} onClick={() => set(r.id, s)}>Mark {s}</Button>
              ))}
            </div>
          </Card>
        </li>
      ))}
    </ul>
  )
}

export default function AdminContent() {
  const [tab, setTab] = useState('challenges')
  return (
    <div className="space-y-5">
      <Tabs value={tab} onChange={setTab} label="Content sections" tabs={[{ value: 'challenges', label: 'Challenges' }, { value: 'daily', label: 'Daily questions' }, { value: 'reports', label: 'Reports' }]} />
      {tab === 'challenges' && <ChallengesAdmin />}
      {tab === 'daily' && <DailyAdmin />}
      {tab === 'reports' && <ReportsAdmin />}
    </div>
  )
}
