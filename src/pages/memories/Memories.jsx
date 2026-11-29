import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownUp, CalendarHeart, Check, FolderOpen, FolderPlus, Heart, Images, Pencil, Trash2, Upload } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import { Card, EmptyState, Skeleton } from '@/components/common/Display'
import Modal, { ConfirmDialog } from '@/components/common/Modal'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { createAlbum, deleteAlbum, deleteMemory, listAlbums, listMemories, renameAlbum, updateMemory } from '@/services/storage/memoryService'
import { albumSummaries, filterByShelf, groupByMonth, memoryStats, onThisDay, relativeYears, sortMemories } from '@/pages/memories/memoryUtils'
import UploadMemoriesModal from '@/pages/memories/UploadMemoriesModal'
import MemoryViewer from '@/pages/memories/MemoryViewer'
import { formatDate } from '@/utils/dates'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

// ---------------------------------------------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------------------------------------------
function Hero({ stats, recent, onAdd, onNewAlbum }) {
  const chips = [
    { icon: Images, text: `${stats.count} photo${stats.count === 1 ? '' : 's'}` },
    { icon: Heart, text: `${stats.favorites} favorite${stats.favorites === 1 ? '' : 's'}` },
    { icon: FolderOpen, text: `${stats.albums} album${stats.albums === 1 ? '' : 's'}` },
    ...(stats.first ? [{ icon: CalendarHeart, text: `Since ${formatDate(stats.first, 'MMM YYYY')}` }] : []),
  ]
  return (
    <section className="relative overflow-hidden rounded-4xl bg-brand-gradient p-6 text-white shadow-glow sm:p-8" aria-label="Memories overview">
      <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-white/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-blush-400/25" aria-hidden />

      {recent.length > 0 && (
        <div className="pointer-events-none absolute right-6 top-1/2 hidden h-36 w-52 -translate-y-1/2 md:block" aria-hidden>
          {recent.map((m, i) => (
            <img
              key={m.id}
              src={m.url}
              alt=""
              className="absolute h-28 w-28 rounded-2xl border-4 border-white object-cover shadow-card"
              style={{ left: i * 36, top: i % 2 ? 22 : 0, transform: `rotate(${(i - 1) * 7}deg)`, zIndex: i }}
            />
          ))}
        </div>
      )}

      <div className="relative max-w-xl">
        <h1 className="flex items-center gap-2 text-3xl sm:text-4xl">Our memories <span aria-hidden>📸</span></h1>
        <p className="mt-1 text-white/85">A private timeline of your moments together. Only the two of you can see it.</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {chips.map(({ icon: Icon, text }) => (
            <li key={text} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold backdrop-blur">
              <Icon className="h-3.5 w-3.5" aria-hidden /> {text}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="white" icon={Upload} onClick={onAdd}>Add memories</Button>
          <button onClick={onNewAlbum} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-white/15 px-5 text-[0.95rem] font-bold text-white backdrop-blur transition-colors hover:bg-white/25">
            <FolderPlus className="h-[1.1em] w-[1.1em]" aria-hidden /> New album
          </button>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Album shelf
// ---------------------------------------------------------------------------------------------------------------
function ShelfCard({ active, onClick, cover, icon: Icon, title, count, tone }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn('group w-28 shrink-0 text-left sm:w-32', 'focus-visible:outline-offset-4')}
    >
      <span
        className={cn(
          'relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-3xl border-2 transition-all',
          active ? 'border-primary-600 shadow-glow' : 'border-transparent shadow-soft group-hover:-translate-y-0.5 group-hover:shadow-card',
          !cover && (tone === 'pink' ? 'bg-gradient-to-br from-blush-300 to-blush-500 text-white' : 'bg-gradient-to-br from-primary-200 to-primary-400 text-primary-900'),
        )}
      >
        {cover ? <img src={cover.url} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" /> : <Icon className="h-8 w-8" aria-hidden />}
        {cover && <span className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" aria-hidden />}
        {cover && Icon && <Icon className="absolute bottom-2 left-2 h-5 w-5 text-white drop-shadow" aria-hidden />}
      </span>
      <span className={cn('mt-1.5 block truncate px-0.5 text-sm font-extrabold', active ? 'text-primary-700' : 'text-ink')}>{title}</span>
      <span className="block px-0.5 text-xs font-semibold text-ink-soft">{count} photo{count === 1 ? '' : 's'}</span>
    </button>
  )
}

function Shelf({ shelf, setShelf, all, favorites, albums, onNewAlbum }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 pt-1 sm:mx-0 sm:px-1" role="group" aria-label="Albums">
      <ShelfCard active={shelf === 'all'} onClick={() => setShelf('all')} cover={all.find((m) => m.url)} icon={Images} title="All photos" count={all.length} />
      <ShelfCard active={shelf === 'fav'} onClick={() => setShelf('fav')} cover={favorites.find((m) => m.url)} icon={Heart} tone="pink" title="Favorites" count={favorites.length} />
      {albums.map((a) => (
        <ShelfCard key={a.id} active={shelf === a.id} onClick={() => setShelf(a.id)} cover={a.cover} icon={FolderOpen} title={a.name} count={a.count} />
      ))}
      <button onClick={onNewAlbum} aria-label="Create a new album" className="group w-28 shrink-0 text-left sm:w-32">
        <span className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-3xl border-2 border-dashed border-primary-200 bg-white text-primary-600 transition-colors group-hover:border-primary-400 group-hover:bg-primary-50">
          <FolderPlus className="h-7 w-7" aria-hidden />
        </span>
        <span className="mt-1.5 block px-0.5 text-sm font-extrabold text-primary-700">New album</span>
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Photo tile
// ---------------------------------------------------------------------------------------------------------------
function Tile({ m, big, selecting, selected, onOpen, onToggleSelect, onFav }) {
  const [loaded, setLoaded] = useState(false)
  const label = m.caption || formatDate(m.memory_date)
  return (
    <li className={cn('group relative overflow-hidden rounded-2xl bg-primary-50 shadow-soft', big ? 'md:col-span-2 md:row-span-2' : 'aspect-square', big && 'aspect-square md:aspect-auto')}>
      <button
        onClick={() => (selecting ? onToggleSelect(m.id) : onOpen(m.id))}
        className="absolute inset-0 block h-full w-full text-left"
        aria-label={selecting ? `${selected ? 'Deselect' : 'Select'} ${label}` : `Open memory ${label}`}
        aria-pressed={selecting ? selected : undefined}
      >
        {m.url ? (
          <img
            ref={(el) => {
              if (el?.complete && el.naturalWidth) setLoaded(true)
            }}
            src={m.url}
            alt={m.caption || 'A shared memory'}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            className={cn('absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105', loaded ? 'opacity-100' : 'opacity-0', selected && 'scale-95 rounded-2xl')}
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-3xl">🖼️</span>
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-2.5 pt-8 text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <span className="block truncate text-xs font-extrabold sm:text-sm">{m.caption || 'Untitled'}</span>
          <span className="block text-[0.7rem] font-semibold text-white/80">{formatDate(m.memory_date)}</span>
        </span>
      </button>

      {selecting ? (
        <span aria-hidden className={cn('pointer-events-none absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-soft transition-colors', selected ? 'bg-primary-600 text-white' : 'bg-black/30 text-transparent')}>
          <Check className="h-4 w-4" />
        </span>
      ) : (
        <button
          onClick={() => onFav(m)}
          aria-pressed={m.is_favorite}
          aria-label={m.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
          className={cn('absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-blush-500 shadow-soft backdrop-blur transition-opacity', !m.is_favorite && 'sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100')}
        >
          <Heart className={cn('h-[1.15rem] w-[1.15rem]', m.is_favorite && 'fill-blush-500')} />
        </button>
      )}
    </li>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------------------------------------------
function MemoriesContent() {
  useDocumentTitle('Our memories')
  const { user } = useAuth()
  const { couple, partner } = useCouple()
  const toast = useToast()
  const memories = useAsync(() => listMemories(couple.id), [couple.id])
  const albums = useAsync(() => listAlbums(couple.id), [couple.id])

  const [shelf, setShelf] = useState('all')
  const [order, setOrder] = useState('newest')
  const [uploading, setUploading] = useState(false)
  const [viewingId, setViewingId] = useState(null)
  const [toDelete, setToDelete] = useState(null)               // a single memory (from the viewer)
  const [bulkDelete, setBulkDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [albumDialog, setAlbumDialog] = useState(null)         // { mode: 'create' } | { mode: 'rename', id }
  const [albumName, setAlbumName] = useState('')
  const [albumDelete, setAlbumDelete] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState(() => new Set())

  const all = useMemo(() => sortMemories(memories.data ?? [], order), [memories.data, order])
  const newest = useMemo(() => sortMemories(memories.data ?? [], 'newest'), [memories.data])
  const albumList = useMemo(() => albumSummaries(albums.data ?? [], memories.data ?? []), [albums.data, memories.data])
  const stats = useMemo(() => memoryStats(memories.data ?? [], albumList.length), [memories.data, albumList.length])
  const favorites = useMemo(() => newest.filter((m) => m.is_favorite), [newest])
  const view = useMemo(() => filterByShelf(all, shelf), [all, shelf])
  const groups = useMemo(() => groupByMonth(view), [view])
  const memories_today = useMemo(() => onThisDay(memories.data ?? []), [memories.data])
  const currentAlbum = albumList.find((a) => a.id === shelf) ?? null
  const mineAlbum = currentAlbum && currentAlbum.created_by === user.id
  const partnerName = partner ? shownName(partner) : ''

  const viewingIndex = viewingId ? view.findIndex((m) => m.id === viewingId) : -1

  // ---- memory actions -----------------------------------------------------------------------------------
  const patchLocal = (id, patch) => memories.setData((rows) => rows.map((x) => (x.id === id ? { ...x, ...patch } : x)))

  const toggleFav = async (m) => {
    patchLocal(m.id, { is_favorite: !m.is_favorite })
    try {
      await updateMemory(m.id, { is_favorite: !m.is_favorite })
    } catch (e) {
      toast.error(friendlyError(e))
      memories.reload()
    }
  }

  const saveMemory = async (id, patch) => {
    await updateMemory(id, patch)
    patchLocal(id, patch)
  }

  const removeOne = async () => {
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
  }

  // ---- selection ------------------------------------------------------------------------------------------
  const toggleSelect = (id) =>
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const endSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
  }
  const chosen = view.filter((m) => selected.has(m.id))
  const chosenMine = chosen.filter((m) => m.uploaded_by === user.id)

  const bulkMove = async (albumId) => {
    const target = albumId === '__none' ? null : albumId
    try {
      await Promise.all(chosen.map((m) => updateMemory(m.id, { album_id: target })))
      toast.success(`Moved ${chosen.length} photo${chosen.length === 1 ? '' : 's'}.`)
      endSelecting()
      memories.reload()
    } catch (e) {
      toast.error(friendlyError(e))
      memories.reload()
    }
  }
  const bulkFavorite = async () => {
    try {
      await Promise.all(chosen.map((m) => updateMemory(m.id, { is_favorite: true })))
      toast.success('Added to favorites.')
      endSelecting()
      memories.reload()
    } catch (e) {
      toast.error(friendlyError(e))
      memories.reload()
    }
  }
  const bulkRemove = async () => {
    setDeleting(true)
    let failed = 0
    for (const m of chosenMine) {
      try {
        await deleteMemory(m)
      } catch {
        failed += 1
      }
    }
    setDeleting(false)
    setBulkDelete(false)
    const done = chosenMine.length - failed
    const skipped = chosen.length - chosenMine.length
    toast[failed ? 'error' : 'success'](`${done} deleted${skipped ? `, ${skipped} kept (only the person who added a photo can delete it)` : ''}${failed ? `, ${failed} failed` : ''}.`)
    endSelecting()
    memories.reload()
  }

  // ---- albums ---------------------------------------------------------------------------------------------
  const openAlbumDialog = (dialog) => {
    setAlbumName(dialog.mode === 'rename' ? currentAlbum?.name ?? '' : '')
    setAlbumDialog(dialog)
  }
  const saveAlbum = async () => {
    const name = albumName.trim()
    if (!name || !albumDialog) return
    try {
      if (albumDialog.mode === 'create') {
        const a = await createAlbum(couple.id, user.id, name)
        await albums.reload()
        setShelf(a.id)
      } else {
        await renameAlbum(albumDialog.id, name)
        await albums.reload()
        toast.success('Album renamed.')
      }
      setAlbumDialog(null)
      setAlbumName('')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }
  const removeAlbum = async () => {
    try {
      await deleteAlbum(currentAlbum.id)
      setAlbumDelete(false)
      setShelf('all')
      await Promise.all([albums.reload(), memories.reload()])
      toast.success('Album deleted. Its photos are still in All photos.')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const loading = memories.loading && !memories.data
  const heading = shelf === 'all' ? 'All photos' : shelf === 'fav' ? 'Favorites' : currentAlbum?.name ?? 'Album'

  return (
    <div className="space-y-6 pb-24">
      <Hero stats={stats} recent={newest.filter((m) => m.url).slice(0, 3)} onAdd={() => setUploading(true)} onNewAlbum={() => openAlbumDialog({ mode: 'create' })} />

      <Shelf shelf={shelf} setShelf={(s) => { setShelf(s); endSelecting() }} all={newest} favorites={favorites} albums={albumList} onNewAlbum={() => openAlbumDialog({ mode: 'create' })} />

      {memories_today.length > 0 && shelf === 'all' && !selecting && (
        <Card className="bg-soft-gradient" aria-label="On this day">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-xl shadow-soft" aria-hidden>📅</span>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg leading-tight">On this day</h2>
              <p className="text-sm text-ink-soft">{memories_today.length === 1 ? 'A memory' : `${memories_today.length} memories`} from {relativeYears(memories_today[0].yearsAgo)}{memories_today.some((m) => m.yearsAgo !== memories_today[0].yearsAgo) ? ' and earlier' : ''}.</p>
            </div>
            <div className="flex -space-x-3">
              {memories_today.slice(0, 4).map((m) => (
                <button key={m.id} onClick={() => setViewingId(m.id)} aria-label={`Open memory from ${relativeYears(m.yearsAgo)}`} className="h-14 w-14 overflow-hidden rounded-2xl border-2 border-white shadow-soft transition-transform hover:z-10 hover:scale-110">
                  {m.url && <img src={m.url} alt="" className="h-full w-full object-cover" />}
                </button>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl">
            <span className="truncate">{heading}</span>
            <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-extrabold text-primary-800">{view.length}</span>
          </h2>
          {currentAlbum && (
            <p className="text-xs font-semibold text-ink-soft">
              {mineAlbum ? 'Your album' : 'Created by your partner'}
              {mineAlbum && (
                <>
                  {' · '}
                  <button onClick={() => openAlbumDialog({ mode: 'rename', id: currentAlbum.id })} className="inline-flex items-center gap-0.5 font-bold text-primary-700 underline"><Pencil className="h-3 w-3" aria-hidden /> Rename</button>
                  {' · '}
                  <button onClick={() => setAlbumDelete(true)} className="inline-flex items-center gap-0.5 font-bold text-danger-deep underline"><Trash2 className="h-3 w-3" aria-hidden /> Delete album</button>
                </>
              )}
            </p>
          )}
        </div>
        {view.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center">
              <span className="sr-only">Sort photos</span>
              <ArrowDownUp className="pointer-events-none absolute left-3 h-4 w-4 text-ink-soft" aria-hidden />
              <select value={order} onChange={(e) => setOrder(e.target.value)} className="min-h-10 appearance-none rounded-xl border border-primary-100 bg-white pl-9 pr-3 text-sm font-bold text-ink focus:outline-none focus:ring-4 focus:ring-primary-100">
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </label>
            <Button size="sm" variant={selecting ? 'primary' : 'secondary'} icon={Check} onClick={() => (selecting ? endSelecting() : setSelecting(true))}>
              {selecting ? 'Done' : 'Select'}
            </Button>
          </div>
        )}
      </div>

      {/* Photos */}
      {loading ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-square rounded-2xl" />)}</div>
      ) : memories.error && !memories.data ? (
        <EmptyState emoji="⚠️" title="Couldn't load memories" description={friendlyError(memories.error)} action={<Button onClick={memories.reload}>Try again</Button>} />
      ) : view.length === 0 ? (
        shelf === 'fav' ? (
          <EmptyState emoji="💜" title="No favorites yet" description="Tap the heart on any photo to keep it here." className="py-12" />
        ) : shelf === 'all' ? (
          <EmptyState emoji="📸" title="No memories here yet" description="Add your first photos. You can pick many at once, and a caption makes them even sweeter." action={<Button icon={Upload} variant="love" onClick={() => setUploading(true)}>Add memories</Button>} className="py-14" />
        ) : (
          <EmptyState emoji="🗂️" title="This album is empty" description="Add photos to it, or move existing ones here with Select." action={<Button icon={Upload} variant="love" onClick={() => setUploading(true)}>Add photos</Button>} className="py-12" />
        )
      ) : (
        groups.map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h3 className="sticky top-16 z-10 -mx-1 mb-2 flex items-baseline gap-2 bg-canvas/90 px-1 py-2 text-base font-extrabold text-ink-soft backdrop-blur">
              {g.label}
              <span className="text-xs font-bold text-ink-soft/70">{g.items.length}</span>
            </h3>
            <ul className="grid grid-flow-dense grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {g.items.map((m, i) => (
                <Tile
                  key={m.id}
                  m={m}
                  big={i === 0 && g.items.length >= 5}
                  selecting={selecting}
                  selected={selected.has(m.id)}
                  onOpen={setViewingId}
                  onToggleSelect={toggleSelect}
                  onFav={toggleFav}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      {/* Bulk actions */}
      {selecting && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-3xl border border-primary-100 bg-white p-3 shadow-card md:bottom-6"
          role="toolbar"
          aria-label="Selected photos"
        >
          <p className="px-2 text-sm font-extrabold" aria-live="polite">{selected.size} selected</p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="bulk-move">Move selected to album</label>
            <select
              id="bulk-move"
              value=""
              disabled={!selected.size}
              onChange={(e) => e.target.value && bulkMove(e.target.value)}
              className="min-h-9 rounded-xl border border-primary-100 bg-white px-2 text-sm font-bold disabled:opacity-50"
            >
              <option value="">Move to…</option>
              <option value="__none">No album</option>
              {albumList.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <Button size="sm" variant="soft" icon={Heart} disabled={!selected.size} onClick={bulkFavorite}>Favorite</Button>
            <Button size="sm" variant="dangerSoft" icon={Trash2} disabled={!chosenMine.length} onClick={() => setBulkDelete(true)}>Delete</Button>
          </div>
        </motion.div>
      )}

      <UploadMemoriesModal open={uploading} onClose={() => setUploading(false)} albums={albums.data ?? []} coupleId={couple.id} userId={user.id} defaultAlbum={currentAlbum ? currentAlbum.id : ''} onDone={() => memories.reload()} />

      {viewingIndex >= 0 && (
        <MemoryViewer
          items={view}
          index={viewingIndex}
          onIndex={(i) => setViewingId(view[i].id)}
          onClose={() => setViewingId(null)}
          albums={albums.data ?? []}
          userId={user.id}
          partnerName={partnerName}
          onSave={saveMemory}
          onToggleFav={toggleFav}
          onDelete={(m) => { setToDelete(m); setViewingId(null) }}
        />
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        loading={deleting}
        title="Delete this memory?"
        description="The photo is permanently removed for both of you. This can't be undone."
        confirmLabel="Delete forever"
        onConfirm={removeOne}
      />

      <ConfirmDialog
        open={bulkDelete}
        onClose={() => setBulkDelete(false)}
        danger
        loading={deleting}
        title={`Delete ${chosenMine.length} photo${chosenMine.length === 1 ? '' : 's'}?`}
        description={`They are permanently removed for both of you.${chosen.length > chosenMine.length ? ` ${chosen.length - chosenMine.length} photo(s) your partner added will be kept, because only the person who added a photo can delete it.` : ''}`}
        confirmLabel="Delete forever"
        onConfirm={bulkRemove}
      />

      <ConfirmDialog
        open={albumDelete}
        onClose={() => setAlbumDelete(false)}
        danger
        title={`Delete the album “${currentAlbum?.name ?? ''}”?`}
        description="Only the album is removed. Its photos stay in All photos."
        confirmLabel="Delete album"
        onConfirm={removeAlbum}
      />

      <Modal
        open={albumDialog !== null}
        onClose={() => setAlbumDialog(null)}
        title={albumDialog?.mode === 'rename' ? 'Rename album' : 'New album'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAlbumDialog(null)}>Cancel</Button>
            <Button disabled={!albumName.trim()} onClick={saveAlbum}>{albumDialog?.mode === 'rename' ? 'Save' : 'Create'}</Button>
          </>
        }
      >
        <Input
          label="Album name"
          value={albumName}
          maxLength={60}
          onChange={(e) => setAlbumName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              saveAlbum()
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
