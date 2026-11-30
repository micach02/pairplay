import { Check, CheckCheck, Copy, Reply, SmilePlus, Star, Trash2 } from 'lucide-react'
import { NOTE_REACTIONS } from '@/data/loveNoteTemplates'
import { formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

/** One-line preview of a note, used in reply quotes. */
export const noteSnippet = (n) => (n?.body?.trim() ? n.body.trim() : n?.image_path ? '📷 Photo' : '')

function Photo({ note, url, mine, onOpen }) {
  if (!url) {
    return <div className="h-44 w-56 animate-pulse rounded-2xl bg-black/10" aria-label="Loading photo" role="img" />
  }
  return (
    <button type="button" onClick={onOpen} aria-label="Open photo" className="block overflow-hidden rounded-2xl focus-visible:outline-offset-4">
      <img
        src={url}
        alt={note.body ? `Photo with the note: ${note.body}` : 'Photo'}
        loading="lazy"
        className={cn('max-h-80 w-full min-w-40 max-w-72 object-cover transition-transform hover:scale-[1.02]', mine ? 'bg-primary-800/40' : 'bg-primary-50')}
        onError={(e) => {
          e.currentTarget.replaceWith(Object.assign(document.createElement('span'), { className: 'block px-4 py-6 text-sm font-semibold opacity-70', textContent: 'This photo is not available right now.' }))
        }}
      />
    </button>
  )
}

/** A message in the conversation: optional reply quote, photo, text, reactions and the little action row. */
export default function NoteBubble({ note, mine, userId, url, quoted, quotedName, highlighted, pickerOpen, onPickerToggle, onOpenPhoto, onFavorite, onReact, onReply, onCopy, onDelete, onJumpTo }) {
  const reactions = Object.entries(note.reactions || {})
  const hasText = Boolean(note.body?.trim())
  const photoOnly = Boolean(note.image_path) && !hasText

  return (
    <div id={`note-${note.id}`} className={cn('group flex flex-col scroll-mt-24', mine ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'relative max-w-[85%] shadow-soft transition-shadow',
          photoOnly ? 'rounded-3xl p-1' : 'rounded-3xl px-4 py-2.5',
          mine ? 'rounded-br-lg bg-gradient-to-br from-primary-600 to-primary-700 text-white' : 'rounded-bl-lg border border-primary-100 bg-white',
          highlighted && 'ring-4 ring-warning/60',
          reactions.length > 0 && 'mb-3',
        )}
      >
        {(note.reply_to || quoted) && (
          <button
            type="button"
            onClick={() => quoted && onJumpTo(quoted.id)}
            disabled={!quoted}
            className={cn('mb-2 block w-full rounded-xl border-l-4 px-3 py-1.5 text-left text-xs', mine ? 'border-white/60 bg-white/15' : 'border-primary-300 bg-primary-50')}
            aria-label={quoted ? `Replying to ${quotedName}: ${noteSnippet(quoted)}` : 'Replying to a note that was deleted'}
          >
            <span className="block font-extrabold">{quoted ? quotedName : 'Earlier note'}</span>
            <span className="line-clamp-2 break-words font-semibold opacity-90">{quoted ? noteSnippet(quoted) : 'This note was deleted.'}</span>
          </button>
        )}
        {note.image_path && <Photo note={note} url={url} mine={mine} onOpen={onOpenPhoto} />}
        {hasText && <p className={cn('whitespace-pre-wrap break-words font-semibold leading-relaxed', note.image_path && 'mt-2')}>{note.body}</p>}
        {reactions.length > 0 && (
          <span className="absolute -bottom-3 right-3 flex gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-sm shadow-soft">
            {reactions.map(([uid, e]) => <span key={uid} title={uid === userId ? 'You reacted' : 'Reacted'}>{e}</span>)}
          </span>
        )}
      </div>

      <div className={cn('mt-1.5 flex items-center gap-1 text-xs font-semibold text-ink-soft', mine && 'flex-row-reverse')}>
        <span>{formatTime(note.created_at)}</span>
        {mine && (note.read_at ? <span className="inline-flex items-center gap-0.5 text-success-deep"><CheckCheck className="h-3.5 w-3.5" aria-hidden />Seen</span> : <span className="inline-flex items-center gap-0.5"><Check className="h-3.5 w-3.5" aria-hidden />Sent</span>)}
        <span className={cn('flex items-center gap-0.5 transition-opacity', !note.is_favorite && 'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100', mine && 'flex-row-reverse')}>
          <button onClick={onReply} aria-label="Reply" className="rounded-lg p-1 hover:bg-primary-50"><Reply className="h-4 w-4" /></button>
          <button onClick={onFavorite} aria-pressed={note.is_favorite} aria-label={note.is_favorite ? 'Remove from favorites' : 'Add to favorites'} className={cn('rounded-lg p-1 hover:bg-primary-50', note.is_favorite && 'sm:opacity-100')}>
            <Star className={cn('h-4 w-4', note.is_favorite && 'fill-warning text-warning')} />
          </button>
          <button onClick={onPickerToggle} aria-label="React" aria-expanded={pickerOpen} className="rounded-lg p-1 hover:bg-primary-50"><SmilePlus className="h-4 w-4" /></button>
          {hasText && <button onClick={onCopy} aria-label="Copy text" className="rounded-lg p-1 hover:bg-primary-50"><Copy className="h-4 w-4" /></button>}
          {mine && <button onClick={onDelete} aria-label="Delete note" className="rounded-lg p-1 hover:bg-danger-soft hover:text-danger-deep"><Trash2 className="h-4 w-4" /></button>}
        </span>
      </div>

      {pickerOpen && (
        <div className="mt-1 flex gap-1 rounded-full bg-white p-1 shadow-card" role="group" aria-label="Choose a reaction">
          {NOTE_REACTIONS.map((e) => (
            <button key={e} className="h-9 w-9 rounded-full text-lg hover:bg-primary-50" onClick={() => onReact(note.reactions?.[userId] === e ? null : e)}>
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

