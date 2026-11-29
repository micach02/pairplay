import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { FolderPlus, Heart, ImagePlus, Trash2, Upload, X } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import { Badge, EmptyState, PageHeader, Skeleton } from '@/components/common/Display'
import Modal, { ConfirmDialog } from '@/components/common/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { createAlbum, deleteMemory, listAlbums, listMemories, updateMemory, uploadMemory } from '@/services/storage/memoryService'
import { MEMORY_MAX_BYTES, MEMORY_TYPES, memorySchema, validateImage } from '@/utils/validation'
import { dayjs, formatDate, isoDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

const MAX_BATCH = 20          // photos per upload
const PARALLEL = 3            // uploads in flight at once (gentle on mobile connections)
const fileKey = (f) => `${f.name}-${f.size}-${f.lastModified}`

function UploadModal({ open, onClose, albums, onDone, coupleId, userId, defaultAlbum }) {
  const toast = useToast()
  const [items, setItems] = useState([])               // [{ key, file, preview }]
  const [problems, setProblems] = useState([])         // human-readable reasons some files were skipped
  const [progress, setProgress] = useState(null)       // { done, total } while uploading
  const itemsRef = useRef(items)
  itemsRef.current = items
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(memorySchema), defaultValues: { caption: '', memory_date: isoDate(), album_id: defaultAlbum || '' } })

  const releaseAll = () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview))
  useEffect(() => {
    if (open) {
      reset({ caption: '', memory_date: isoDate(), album_id: defaultAlbum || '' })
      setProblems([])
      setProgress(null)
    } else {
      releaseAll()
      setItems([])
    }
  }, [open, reset, defaultAlbum]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => releaseAll, []) // eslint-disable-line react-hooks/exhaustive-deps

  const add = (fileList) => {
    const incoming = [...(fileList || [])]
    if (!incoming.length) return
    const have = new Set(itemsRef.current.map((i) => i.key))
    const skipped = []
    const fresh = []
    for (const f of incoming) {
      const key = fileKey(f)
      if (have.has(key)) continue                                            // same photo picked twice
      const problem = validateImage(f, { maxBytes: MEMORY_MAX_BYTES, types: MEMORY_TYPES })
      if (problem) {
        skipped.push(`${f.name || 'A file'}: ${problem}`)
        continue
      }
      if (itemsRef.current.length + fresh.length >= MAX_BATCH) {
        skipped.push(`Only ${MAX_BATCH} photos at a time. The rest were left out.`)
        break
      }
      have.add(key)
      fresh.push({ key, file: f, preview: URL.createObjectURL(f) })
    }
    setProblems([...new Set(skipped)])
    if (fresh.length) setItems((cur) => [...cur, ...fresh])
  }

  const remove = (key) => {
    setItems((cur) => {
      const gone = cur.find((i) => i.key === key)
      if (gone) URL.revokeObjectURL(gone.preview)
      return cur.filter((i) => i.key !== key)
    })
  }

  const submit = async (v) => {
    if (!items.length) return setProblems(['Choose at least one photo first.'])
    const queue = [...items]
    const failed = []
    let done = 0
    setProgress({ done: 0, total: queue.length })
    const worker = async () => {
      while (queue.length) {
        const it = queue.shift()
        try {
          await uploadMemory({ coupleId, userId, file: it.file, caption: v.caption, memoryDate: v.memory_date, albumId: v.album_id })
          done += 1
          setProgress({ done, total: items.length })
          setItems((cur) => cur.filter((x) => x.key !== it.key))          // saved photos leave the list as they finish
          URL.revokeObjectURL(it.preview)
        } catch (e) {
          failed.push({ it, e })
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker))
    setProgress(null)
    if (done) onDone()
    if (!failed.length) {
      toast.success(done === 1 ? 'Memory saved 📸' : `${done} memories saved 📸`)
      onClose()
    } else {
      setProblems([`${failed.length} photo${failed.length > 1 ? 's' : ''} didn't upload (${friendlyError(failed[0].e)}). They are still in the list, so you can try again.`])
      toast.error(done ? `${done} saved, ${failed.length} failed.` : friendlyError(failed[0].e))
    }
  }

  const busy = progress !== null
  const count = items.length

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title="Add memories" description="Photos are stored privately. Only the two of you can open them.">
      <form onSubmit={handleSubmit(submit)} className="space-y-3" noValidate>
        <input
          type="file"
          multiple
          accept={MEMORY_TYPES.join(',')}
          className="sr-only"
          id="memory-file"
          disabled={busy}
          onChange={(e) => {
            add(e.target.files)
            e.target.value = ''                                              // lets the same photo be picked again later
          }}
        />
        {count === 0 ? (
          <label
            htmlFor="memory-file"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              add(e.dataTransfer.files)
            }}
            className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl border-2 border-dashed border-primary-200 bg-canvas text-center hover:border-primary-400 focus-within:ring-4 focus-within:ring-primary-100"
          >
            <ImagePlus className="h-8 w-8 text-primary-500" aria-hidden />
            <span className="font-bold">Tap to choose photos</span>
            <span className="text-xs text-ink-soft">Pick several at once · JPG, PNG, WebP or GIF · up to {MEMORY_MAX_BYTES / 1024 / 1024} MB each</span>
          </label>
        ) : (
          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files) }}>
            <ul className="grid grid-cols-3 gap-2" aria-label={`${count} photo${count > 1 ? 's' : ''} selected`}>
              {items.map((i) => (
                <li key={i.key} className="relative aspect-square overflow-hidden rounded-2xl bg-canvas">
                  <img src={i.preview} alt={`Selected photo ${i.file.name}`} className="h-full w-full object-cover" />
                  {!busy && (
                    <button type="button" onClick={() => remove(i.key)} aria-label={`Remove ${i.file.name}`} className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-ink/70 text-white hover:bg-ink">
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  )}
                </li>
              ))}
              {count < MAX_BATCH && !busy && (
                <li>
                  <label htmlFor="memory-file" className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-primary-200 bg-canvas text-xs font-bold text-primary-700 hover:border-primary-400">
                    <ImagePlus className="h-6 w-6" aria-hidden />
                    Add more
                  </label>
                </li>
              )}
            </ul>
            <p className="mt-1.5 text-xs font-semibold text-ink-soft">{count} of {MAX_BATCH} photos</p>
          </div>
        )}
        {problems.length > 0 && (
          <ul role="alert" className="space-y-0.5 text-xs font-semibold text-danger-deep">
            {problems.map((m) => <li key={m}>{m}</li>)}
          </ul>
        )}
        <Textarea label={count > 1 ? 'Caption (used for every photo)' : 'Caption'} rows={2} maxLength={500} error={errors.caption?.message} {...register('caption')} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date" type="date" max={isoDate()} error={errors.memory_date?.message} {...register('memory_date')} />
          <Select label="Album" {...register('album_id')}>
            <option value="">No album</option>
            {albums.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="love" full icon={Upload} loading={busy} disabled={count === 0}>
          {busy ? `Saving ${progress.done} of ${progress.total}…` : count > 1 ? `Save ${count} memories` : 'Save memory'}
        </Button>
      </form>
    </Modal>
  )
}

function MemoriesContent() {
  useDocumentTitle('Our memories')
  const { user } = useAuth()
  const { couple } = useCouple()
  const toast = useToast()
  const memories = useAsync(() => listMemories(couple.id), [couple.id])
  const albums = useAsync(() => listAlbums(couple.id), [couple.id])
  const [album, setAlbum] = useState('all')
  const [uploading, setUploading] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [newAlbum, setNewAlbum] = useState(false)
  const [albumName, setAlbumName] = useState('')

  const makeAlbum = async () => {
    const name = albumName.trim()
    if (!name) return
    try {
      const a = await createAlbum(couple.id, user.id, name)
      setAlbumName('')
      setNewAlbum(false)
      await albums.reload()
      setAlbum(a.id)
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const list = useMemo(() => {
    const m = memories.data ?? []
    if (album === 'all') return m
    if (album === 'fav') return m.filter((x) => x.is_favorite)
    return m.filter((x) => x.album_id === album)
  }, [memories.data, album])

  const groups = useMemo(() => {
    const g = new Map()
    list.forEach((m) => {
      const key = dayjs(m.memory_date).format('MMMM YYYY')
      g.set(key, [...(g.get(key) ?? []), m])
    })
    return [...g.entries()]
  }, [list])

  const toggleFav = async (m) => {
    memories.setData((rows) => rows.map((x) => (x.id === m.id ? { ...x, is_favorite: !x.is_favorite } : x)))
    try {
      await updateMemory(m.id, { is_favorite: !m.is_favorite })
    } catch (e) {
      toast.error(friendlyError(e))
      memories.reload()
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={ImagePlus}
        title="Our memories"
        subtitle="A private timeline of your moments together."
        actions={
          <>
            <Button variant="secondary" icon={FolderPlus} onClick={() => setNewAlbum(true)}>New album</Button>
            <Button variant="love" icon={Upload} onClick={() => setUploading(true)}>Add memories</Button>
          </>
        }
      />

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Albums">
        {[{ id: 'all', name: 'All' }, { id: 'fav', name: '♥ Favorites' }, ...(albums.data ?? [])].map((a) => (
          <button key={a.id} onClick={() => setAlbum(a.id)} aria-pressed={album === a.id} className={cn('min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold', album === a.id ? 'border-primary-600 bg-primary-600 text-white' : 'border-primary-100 bg-white text-ink-soft hover:border-primary-300')}>
            {a.name}
          </button>
        ))}
      </div>

      {memories.loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-square rounded-3xl" />)}</div>
      ) : memories.error ? (
        <EmptyState emoji="⚠️" title="Couldn't load memories" description={friendlyError(memories.error)} action={<Button onClick={memories.reload}>Try again</Button>} />
      ) : list.length === 0 ? (
        <EmptyState emoji="📸" title="No memories here yet" description="Add your first photos. You can pick many at once, and a caption makes them even sweeter." action={<Button icon={Upload} variant="love" onClick={() => setUploading(true)}>Add memories</Button>} />
      ) : (
        groups.map(([month, items]) => (
          <section key={month} aria-label={month}>
            <h2 className="mb-3 text-lg text-ink-soft">{month}</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((m) => (
                <li key={m.id} className="group relative overflow-hidden rounded-3xl bg-white shadow-soft">
                  <button onClick={() => setViewing(m)} className="block w-full text-left" aria-label={`Open memory ${m.caption || formatDate(m.memory_date)}`}>
                    {m.url ? <img src={m.url} alt={m.caption || 'A shared memory'} loading="lazy" decoding="async" className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105" /> : <div className="flex aspect-square items-center justify-center bg-primary-50 text-3xl">🖼️</div>}
                    <div className="p-2.5">
                      <p className="truncate text-sm font-bold">{m.caption || 'Untitled'}</p>
                      <p className="text-xs font-semibold text-ink-soft">{formatDate(m.memory_date)}</p>
                    </div>
                  </button>
                  <button onClick={() => toggleFav(m)} aria-pressed={m.is_favorite} aria-label={m.is_favorite ? 'Remove from favorites' : 'Add to favorites'} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-blush-500 shadow-soft">
                    <Heart className={cn('h-5 w-5', m.is_favorite && 'fill-blush-500')} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <UploadModal open={uploading} onClose={() => setUploading(false)} albums={albums.data ?? []} coupleId={couple.id} userId={user.id} defaultAlbum={album !== 'all' && album !== 'fav' ? album : ''} onDone={() => memories.reload()} />

      <Modal open={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing?.caption || 'Memory'} description={viewing ? formatDate(viewing.memory_date, 'dddd, MMMM D, YYYY') : ''} size="lg"
        footer={viewing && (
          <>
            {viewing.uploaded_by === user.id ? <Button variant="dangerSoft" icon={Trash2} onClick={() => { setToDelete(viewing); setViewing(null) }}>Delete</Button> : <Badge tone="gray">Added by your partner</Badge>}
            <Button variant="secondary" onClick={() => setViewing(null)}>Close</Button>
          </>
        )}
      >
        {viewing?.url && <img src={viewing.url} alt={viewing.caption || 'Memory'} className="max-h-[60dvh] w-full rounded-2xl object-contain" />}
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        loading={deleting}
        title="Delete this memory?"
        description="The photo is permanently removed for both of you. This can't be undone."
        confirmLabel="Delete forever"
        onConfirm={async () => {
          setDeleting(true)
          try {
            await deleteMemory(toDelete)
            toast.success('Memory deleted.')
            setToDelete(null)
            memories.reload()
          } catch (e) {
            toast.error(friendlyError(e))
          } finally {
            setDeleting(false)
          }
        }}
      />

      <Modal open={newAlbum} onClose={() => setNewAlbum(false)} title="New album" size="sm"
        footer={<><Button variant="secondary" onClick={() => setNewAlbum(false)}>Cancel</Button><Button disabled={!albumName.trim()} onClick={makeAlbum}>Create</Button></>}
      >
        <Input
          label="Album name"
          value={albumName}
          maxLength={60}
          onChange={(e) => setAlbumName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              makeAlbum()
            }
          }}
          placeholder="Summer 2025"
          enterKeyHint="done"
          data-autofocus
        />
      </Modal>
    </div>
  )
}

export default function Memories() {
  return (
    <RequireCouple feature="Memories">
      <MemoriesContent />
    </RequireCouple>
  )
}
