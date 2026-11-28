import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { FolderPlus, Heart, ImagePlus, Trash2, Upload } from 'lucide-react'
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

function UploadModal({ open, onClose, albums, onDone, coupleId, userId, defaultAlbum }) {
  const toast = useToast()
  const fileRef = useRef(null)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [fileError, setFileError] = useState('')
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(memorySchema), defaultValues: { caption: '', memory_date: isoDate(), album_id: defaultAlbum || '' } })

  useEffect(() => {
    if (open) reset({ caption: '', memory_date: isoDate(), album_id: defaultAlbum || '' })
  }, [open, reset, defaultAlbum])
  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const pick = (f) => {
    const problem = validateImage(f, { maxBytes: MEMORY_MAX_BYTES, types: MEMORY_TYPES })
    setFileError(problem || '')
    setFile(problem ? null : f)
  }

  const submit = async (v) => {
    if (!file) return setFileError('Choose a photo first.')
    try {
      await uploadMemory({ coupleId, userId, file, caption: v.caption, memoryDate: v.memory_date, albumId: v.album_id })
      toast.success('Memory saved 📸')
      setFile(null)
      onDone()
      onClose()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add a memory" description="Photos are stored privately. Only the two of you can open them.">
      <form onSubmit={handleSubmit(submit)} className="space-y-3" noValidate>
        <input ref={fileRef} type="file" accept={MEMORY_TYPES.join(',')} className="sr-only" id="memory-file" onChange={(e) => pick(e.target.files?.[0])} />
        <label
          htmlFor="memory-file"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            pick(e.dataTransfer.files?.[0])
          }}
          className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl border-2 border-dashed border-primary-200 bg-canvas text-center hover:border-primary-400 focus-within:ring-4 focus-within:ring-primary-100"
        >
          {preview ? <img src={preview} alt="Selected photo preview" className="max-h-64 w-full object-contain" /> : (
            <>
              <ImagePlus className="h-8 w-8 text-primary-500" aria-hidden />
              <span className="font-bold">Tap to choose a photo</span>
              <span className="text-xs text-ink-soft">JPG, PNG, WebP or GIF · up to {MEMORY_MAX_BYTES / 1024 / 1024} MB</span>
            </>
          )}
        </label>
        {fileError && <p role="alert" className="text-xs font-semibold text-danger-deep">{fileError}</p>}
        <Textarea label="Caption" rows={2} maxLength={500} error={errors.caption?.message} {...register('caption')} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date" type="date" max={isoDate()} error={errors.memory_date?.message} {...register('memory_date')} />
          <Select label="Album" {...register('album_id')}>
            <option value="">No album</option>
            {albums.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="love" full icon={Upload} loading={isSubmitting}>Save memory</Button>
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
            <Button variant="love" icon={Upload} onClick={() => setUploading(true)}>Add memory</Button>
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
        <EmptyState emoji="📸" title="No memories here yet" description="Add your first photo. A caption makes it even sweeter." action={<Button icon={Upload} variant="love" onClick={() => setUploading(true)}>Add a memory</Button>} />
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
        footer={<><Button variant="secondary" onClick={() => setNewAlbum(false)}>Cancel</Button><Button disabled={!albumName.trim()} onClick={async () => {
          try {
            const a = await createAlbum(couple.id, user.id, albumName.trim())
            setAlbumName('')
            setNewAlbum(false)
            await albums.reload()
            setAlbum(a.id)
          } catch (e) {
            toast.error(friendlyError(e))
          }
        }}>Create</Button></>}
      >
        <Input label="Album name" value={albumName} maxLength={60} onChange={(e) => setAlbumName(e.target.value)} placeholder="Summer 2025" />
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
