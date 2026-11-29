import { useState } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Select, Textarea, Toggle } from '@/components/common/Input'
import { Badge, Card, EmptyState, ErrorState, Skeleton } from '@/components/common/Display'
import Modal, { ConfirmDialog } from '@/components/common/Modal'
import { useAsync } from '@/hooks/useAsync'
import { useDebounce } from '@/hooks/useMisc'
import { useToast } from '@/contexts/ToastContext'
import { adminDeleteQuestion, adminListGames, adminListQuestions, adminSaveQuestion, adminToggleQuestion } from '@/services/admin/adminService'
import { friendlyError } from '@/utils/errors'

const TYPES = [
  { value: 'text', label: 'Free text' },
  { value: 'choice', label: 'Multiple choice' },
  { value: 'truth', label: 'Truth' },
  { value: 'dare', label: 'Dare' },
]

function toForm(q, gameId) {
  if (!q) return { game_id: gameId, prompt: '', category: '', question_type: 'text', difficulty: 'easy', points: 10, is_active: true, options: [{ label: '' }, { label: '' }], correct_index: -1 }
  const opts = [...(q.game_question_options || [])].sort((a, b) => a.position - b.position)
  const key = Array.isArray(q.game_question_keys) ? q.game_question_keys[0] : q.game_question_keys
  return {
    ...q,
    options: opts.length ? opts : [{ label: '' }, { label: '' }],
    correct_index: key?.correct_option_id ? opts.findIndex((o) => o.id === key.correct_option_id) : -1,
  }
}

function QuestionEditor({ question, games, gameId, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState(() => toForm(question, gameId))
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const setOpt = (i, patch) => set('options', f.options.map((o, j) => (j === i ? { ...o, ...patch } : o)))
  const isChoice = f.question_type === 'choice'
  const valid = f.game_id && f.prompt.trim().length >= 3 && (!isChoice || f.options.filter((o) => o.label?.trim()).length >= 2)

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={question ? 'Edit question' : 'New question'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!valid} loading={busy} onClick={async () => {
            setBusy(true)
            try {
              await adminSaveQuestion(f)
              toast.success('Question saved.')
              onSaved()
              onClose()
            } catch (e) {
              toast.error(friendlyError(e))
              setBusy(false)
            }
          }}>Save</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Select label="Game" value={f.game_id} onChange={(e) => set('game_id', e.target.value)}>
          {games.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </Select>
        <Textarea label="Question / prompt" rows={3} maxLength={500} value={f.prompt} onChange={(e) => set('prompt', e.target.value)} />
        <Input label="Tip (optional)" value={f.hint ?? ''} maxLength={500} onChange={(e) => set('hint', e.target.value)} hint="A short note shown under the question, e.g. explaining a local term like kamayan." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Select label="Type" value={f.question_type} onChange={(e) => set('question_type', e.target.value)} options={TYPES} />
          <Select label="Difficulty" value={f.difficulty} onChange={(e) => set('difficulty', e.target.value)} options={['easy', 'medium', 'spicy'].map((v) => ({ value: v, label: v }))} />
          <Input label="Points" type="number" min={0} max={100} value={f.points} onChange={(e) => set('points', e.target.value)} />
          <Input label="Sub-category" value={f.category ?? ''} onChange={(e) => set('category', e.target.value)} placeholder="funny" />
        </div>
        {isChoice && (
          <fieldset className="space-y-2 rounded-2xl bg-canvas p-3">
            <legend className="px-1 text-sm font-extrabold">Answer options (mark the correct one for trivia)</legend>
            {f.options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="correct" aria-label={`Option ${i + 1} is correct`} checked={f.correct_index === i} onChange={() => set('correct_index', i)} className="h-5 w-5 text-primary-600" />
                <Input label={`Option ${i + 1}`} wrapperClassName="flex-1 [&>label]:sr-only" value={o.label ?? ''} onChange={(e) => setOpt(i, { label: e.target.value })} placeholder={`Option ${i + 1}`} />
                <Input label="Emoji" wrapperClassName="w-20 [&>label]:sr-only" maxLength={4} value={o.emoji ?? ''} onChange={(e) => setOpt(i, { emoji: e.target.value })} placeholder="😀" />
                <Input label="Tag" wrapperClassName="w-24 [&>label]:sr-only" value={o.tag ?? ''} onChange={(e) => setOpt(i, { tag: e.target.value })} placeholder="tag" />
                <button type="button" aria-label={`Remove option ${i + 1}`} disabled={f.options.length <= 2} onClick={() => setF((x) => ({ ...x, options: x.options.filter((_, j) => j !== i), correct_index: x.correct_index === i ? -1 : x.correct_index > i ? x.correct_index - 1 : x.correct_index }))} className="rounded-xl p-2 text-ink-soft hover:bg-danger-soft disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            {f.options.length < 8 && <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={() => set('options', [...f.options, { label: '' }])}>Add option</Button>}
          </fieldset>
        )}
        <Toggle label="Active" checked={f.is_active} onChange={(v) => set('is_active', v)} />
      </div>
    </Modal>
  )
}

export default function AdminQuestions() {
  const toast = useToast()
  const games = useAsync(adminListGames, [])
  const [gameId, setGameId] = useState('')
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search, 300)
  const list = useAsync(() => adminListQuestions({ gameId: gameId || undefined, search: debounced }), [gameId, debounced])
  const [editing, setEditing] = useState(undefined) // undefined=closed, null=new, object=edit
  const [toDelete, setToDelete] = useState(null)

  if (games.loading) return <Skeleton className="h-64 w-full rounded-3xl" />

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[14rem_1fr_auto]">
        <Select label="Game" value={gameId} onChange={(e) => setGameId(e.target.value)}>
          <option value="">All games</option>
          {games.data?.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </Select>
        <Input label="Search" icon={Search} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a question…" />
        <div className="flex items-end"><Button icon={Plus} variant="love" onClick={() => setEditing(null)}>New question</Button></div>
      </div>

      {list.loading ? (
        <Skeleton className="h-64 w-full rounded-3xl" />
      ) : list.error ? (
        <ErrorState message={friendlyError(list.error)} onRetry={list.reload} />
      ) : list.data.length === 0 ? (
        <EmptyState emoji="🔎" title="No questions found" />
      ) : (
        <ul className="space-y-2">
          {list.data.map((q) => (
            <li key={q.id}>
              <Card className="!p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-bold">{q.prompt}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge tone="purple">{games.data?.find((g) => g.id === q.game_id)?.title}</Badge>
                      <Badge tone="gray">{q.question_type}</Badge>
                      {q.category && <Badge tone="gray">{q.category}</Badge>}
                      <Badge tone={q.difficulty === 'spicy' ? 'pink' : q.difficulty === 'medium' ? 'amber' : 'green'}>{q.difficulty}</Badge>
                      {!q.is_active && <Badge tone="red">Disabled</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="secondary" onClick={async () => { try { await adminToggleQuestion(q.id, !q.is_active); list.reload() } catch (e) { toast.error(friendlyError(e)) } }}>{q.is_active ? 'Disable' : 'Enable'}</Button>
                    <button aria-label="Edit question" onClick={() => setEditing(q)} className="rounded-xl p-2 hover:bg-primary-50"><Pencil className="h-4 w-4" /></button>
                    <button aria-label="Delete question" onClick={() => setToDelete(q)} className="rounded-xl p-2 text-ink-soft hover:bg-danger-soft hover:text-danger-deep"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink-soft">Showing up to 200 global questions. Couples' custom questions are private and not listed here.</p>

      {editing !== undefined && <QuestionEditor question={editing} games={(games.data || []).filter((g) => g.engine !== 'challenges')} gameId={gameId || games.data?.[0]?.id} onClose={() => setEditing(undefined)} onSaved={list.reload} />}
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        title="Delete this question?"
        description="Past games that used it keep their results."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await adminDeleteQuestion(toDelete.id)
            setToDelete(null)
            list.reload()
          } catch (e) {
            toast.error(friendlyError(e))
          }
        }}
      />
    </div>
  )
}
