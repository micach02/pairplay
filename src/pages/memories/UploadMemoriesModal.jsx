import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ImagePlus, Upload, X } from 'lucide-react'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import { useToast } from '@/contexts/ToastContext'
import { uploadMemory } from '@/services/storage/memoryService'
import { MEMORY_MAX_BYTES, MEMORY_TYPES, memorySchema, validateImage } from '@/utils/validation'
import { isoDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'

const MAX_BATCH = 20          // photos per upload
const PARALLEL = 3            // uploads in flight at once (gentle on mobile connections)
const fileKey = (f) => `${f.name}-${f.size}-${f.lastModified}`

export default function UploadMemoriesModal({ open, onClose, albums, onDone, coupleId, userId, defaultAlbum }) {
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
