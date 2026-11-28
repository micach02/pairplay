import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Select, Textarea, Toggle } from '@/components/common/Input'
import { Badge, Card, ErrorState, Skeleton } from '@/components/common/Display'
import Modal, { ConfirmDialog } from '@/components/common/Modal'
import { useAsync } from '@/hooks/useAsync'
import { useToast } from '@/contexts/ToastContext'
import { adminDeleteCategory, adminListCategories, adminListGames, adminSaveCategory, adminUpdateGame } from '@/services/admin/adminService'
import { friendlyError } from '@/utils/errors'

function GameEditor({ game, categories, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState(game)
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${game.title}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} onClick={async () => {
            setBusy(true)
            try {
              await adminUpdateGame(game.id, { ...f, duration_minutes: Number(f.duration_minutes), default_rounds: Number(f.default_rounds) })
              toast.success('Game updated.')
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
        <Input label="Title" value={f.title} onChange={(e) => set('title', e.target.value)} />
        <Textarea label="Description" rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} />
        <Textarea label="Instructions" rows={5} value={f.instructions ?? ''} onChange={(e) => set('instructions', e.target.value)} hint="One step per line." />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Category" value={f.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select label="Difficulty" value={f.difficulty} onChange={(e) => set('difficulty', e.target.value)} options={['easy', 'medium', 'spicy'].map((v) => ({ value: v, label: v }))} />
          <Input label="Duration (min)" type="number" min={1} value={f.duration_minutes} onChange={(e) => set('duration_minutes', e.target.value)} />
          <Input label="Default rounds" type="number" min={1} max={50} value={f.default_rounds} onChange={(e) => set('default_rounds', e.target.value)} />
        </div>
        <Toggle label="Active" description="Inactive games disappear from the library." checked={f.is_active} onChange={(v) => set('is_active', v)} />
        <Toggle label="Featured" checked={f.is_featured} onChange={(v) => set('is_featured', v)} />
      </div>
    </Modal>
  )
}

function CategoryEditor({ cat, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState(cat)
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const valid = f.name?.trim() && /^[a-z0-9-]+$/.test(f.slug || '')
  return (
    <Modal
      open
      onClose={onClose}
      title={cat.id ? 'Edit category' : 'New category'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!valid} loading={busy} onClick={async () => {
            setBusy(true)
            try {
              await adminSaveCategory(f)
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
        <Input label="Name" value={f.name ?? ''} onChange={(e) => set('name', e.target.value)} />
        <Input label="Slug" value={f.slug ?? ''} onChange={(e) => set('slug', e.target.value.toLowerCase())} hint="lowercase letters, numbers and dashes" error={f.slug && !/^[a-z0-9-]+$/.test(f.slug) ? 'Use lowercase letters, numbers and dashes' : undefined} />
        <Input label="Icon (emoji)" value={f.icon ?? ''} maxLength={4} onChange={(e) => set('icon', e.target.value)} />
        <Textarea label="Description" rows={2} value={f.description ?? ''} onChange={(e) => set('description', e.target.value)} />
        <Input label="Sort order" type="number" value={f.sort_order ?? 0} onChange={(e) => set('sort_order', e.target.value)} />
        <Toggle label="Active" checked={f.is_active ?? true} onChange={(v) => set('is_active', v)} />
      </div>
    </Modal>
  )
}

export default function AdminGames() {
  const toast = useToast()
  const games = useAsync(adminListGames, [])
  const cats = useAsync(adminListCategories, [])
  const [editGame, setEditGame] = useState(null)
  const [editCat, setEditCat] = useState(null)
  const [delCat, setDelCat] = useState(null)

  const quick = async (g, patch) => {
    try {
      await adminUpdateGame(g.id, patch)
      games.reload()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  if (games.loading || cats.loading) return <Skeleton className="h-72 w-full rounded-3xl" />
  if (games.error || cats.error) return <ErrorState message={friendlyError(games.error || cats.error)} onRetry={() => { games.reload(); cats.reload() }} />

  return (
    <div className="space-y-8">
      <section aria-label="Games">
        <h2 className="mb-3 text-xl">Games</h2>
        <ul className="space-y-2">
          {games.data.map((g) => (
            <li key={g.id}>
              <Card className="flex flex-wrap items-center gap-3 !p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">{g.title} <span className="text-xs font-bold text-ink-soft">/{g.slug}</span></p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone="gray">{g.engine}</Badge>
                    <Badge tone={g.is_active ? 'green' : 'red'}>{g.is_active ? 'Active' : 'Disabled'}</Badge>
                    {g.is_featured && <Badge tone="pink">Featured</Badge>}
                  </div>
                </div>
                <Button size="sm" variant={g.is_active ? 'secondary' : 'primary'} onClick={() => quick(g, { is_active: !g.is_active })}>{g.is_active ? 'Disable' : 'Enable'}</Button>
                <Button size="sm" variant="secondary" onClick={() => quick(g, { is_featured: !g.is_featured })}>{g.is_featured ? 'Unfeature' : 'Feature'}</Button>
                <Button size="sm" variant="soft" icon={Pencil} onClick={() => setEditGame(g)}>Edit</Button>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Categories">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xl">Categories</h2>
          <Button size="sm" icon={Plus} onClick={() => setEditCat({ is_active: true, sort_order: (cats.data.at(-1)?.sort_order ?? 0) + 1 })}>New category</Button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {cats.data.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-soft">
              <span className="text-2xl" aria-hidden>{c.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-extrabold">{c.name}</p>
                <p className="text-xs font-semibold text-ink-soft">{c.slug}{!c.is_active && ' · disabled'}</p>
              </div>
              <button aria-label={`Edit ${c.name}`} onClick={() => setEditCat(c)} className="rounded-xl p-2 hover:bg-primary-50"><Pencil className="h-4 w-4" /></button>
              <button aria-label={`Delete ${c.name}`} onClick={() => setDelCat(c)} className="rounded-xl p-2 text-ink-soft hover:bg-danger-soft hover:text-danger-deep"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      </section>

      {editGame && <GameEditor game={editGame} categories={cats.data} onClose={() => setEditGame(null)} onSaved={games.reload} />}
      {editCat && <CategoryEditor cat={editCat} onClose={() => setEditCat(null)} onSaved={cats.reload} />}
      <ConfirmDialog
        open={Boolean(delCat)}
        onClose={() => setDelCat(null)}
        danger
        title={`Delete “${delCat?.name}”?`}
        description="Games in this category become uncategorised."
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await adminDeleteCategory(delCat.id)
            setDelCat(null)
            cats.reload()
            games.reload()
          } catch (e) {
            toast.error(friendlyError(e))
          }
        }}
      />
    </div>
  )
}
