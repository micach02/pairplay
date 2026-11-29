import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarClock, CalendarHeart, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import RequireCouple from '@/components/couple/RequireCouple'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import { Badge, Card, EmptyState, Skeleton } from '@/components/common/Display'
import Hero, { HeroChip } from '@/components/common/Hero'
import Modal, { ConfirmDialog } from '@/components/common/Modal'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { deleteEvent, fetchEvents, saveEvent } from '@/services/couples/activityService'
import { monthGrid, nextAnniversary, nextMonthsary, occurrencesInMonth } from '@/utils/calendar'
import { dayjs, daysUntil, isoDate, nextOccurrence } from '@/utils/dates'
import { relativeDay } from '@/utils/milestones'
import { eventSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { birthdayEvents } from '@/utils/profile'
import { cn } from '@/utils/cn'

const KIND = {
  anniversary: { icon: '💍', label: 'Anniversary', dot: 'bg-blush-500', chip: 'bg-blush-100 text-blush-800' },
  monthsary: { icon: '💞', label: 'Monthsary', dot: 'bg-blush-300', chip: 'bg-blush-50 text-blush-700' },   // generated from the anniversary date, never stored
  birthday: { icon: '🎂', label: 'Birthday', dot: 'bg-warning', chip: 'bg-warning-soft text-warning-deep' },
  special: { icon: '✨', label: 'Special occasion', dot: 'bg-primary-500', chip: 'bg-primary-100 text-primary-800' },
  custom: { icon: '📌', label: 'Custom', dot: 'bg-success', chip: 'bg-success-soft text-success-deep' },
}

function EventModal({ open, onClose, initial, onSaved, coupleId, userId }) {
  const toast = useToast()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(eventSchema),
    values: {
      title: initial?.title ?? '',
      kind: initial?.kind ?? 'custom',
      event_date: initial?.event_date ?? isoDate(),
      repeats_yearly: initial?.repeats_yearly ?? false,
      reminder_days_before: initial?.reminder_days_before ?? 1,
      notes: initial?.notes ?? '',
    },
  })
  const submit = async (v) => {
    try {
      await saveEvent(coupleId, userId, { ...v, id: initial?.id })
      toast.success(initial?.id ? 'Event updated.' : 'Event added.')
      onSaved()
      onClose()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={initial?.id ? 'Edit event' : 'Add an event'}>
      <form onSubmit={handleSubmit(submit)} className="space-y-3" noValidate>
        <Input label="Title" placeholder="Our first date anniversary" error={errors.title?.message} {...register('title')} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Type" options={Object.entries(KIND).filter(([value]) => value !== 'monthsary').map(([value, k]) => ({ value, label: `${k.icon} ${k.label}` }))} {...register('kind')} />
          <Input label="Date" type="date" error={errors.event_date?.message} {...register('event_date')} />
        </div>
        <Select label="Remind me" options={[{ value: 0, label: 'On the day' }, { value: 1, label: '1 day before' }, { value: 3, label: '3 days before' }, { value: 7, label: '1 week before' }, { value: 14, label: '2 weeks before' }]} {...register('reminder_days_before')} />
        <label className="flex cursor-pointer items-center gap-3 text-sm font-bold">
          <input type="checkbox" className="h-5 w-5 rounded border-primary-300 text-primary-600 focus:ring-primary-300" {...register('repeats_yearly')} />
          Repeats every year
        </label>
        <Textarea label="Notes (optional)" rows={2} maxLength={500} {...register('notes')} />
        <Button type="submit" variant="love" full loading={isSubmitting}>Save event</Button>
      </form>
    </Modal>
  )
}

function CalendarContent() {
  useDocumentTitle('Calendar')
  const { user, profile } = useAuth()
  const { couple, partner } = useCouple()
  const toast = useToast()
  const events = useAsync(() => fetchEvents(couple.id), [couple.id])
  const [month, setMonth] = useState(dayjs().startOf('month'))
  const [selected, setSelected] = useState(dayjs())
  const [editing, setEditing] = useState(null)
  const [toDelete, setToDelete] = useState(null)

  // birthdays come from the two profiles, so they are always in sync and never stored as events
  const birthdays = useMemo(() => birthdayEvents([
    { id: user.id, name: shownName(profile), birthday: profile?.birthday, you: true, to: '/profile/edit' },
    ...(partner ? [{ id: partner.id, name: shownName(partner), birthday: partner.birthday, to: '/profile/partner' }] : []),
  ]), [user.id, profile, partner])
  const allEvents = useMemo(() => [...(events.data ?? []), ...birthdays], [events.data, birthdays])

  const occ = useMemo(() => occurrencesInMonth(allEvents, couple.anniversary, month), [allEvents, couple.anniversary, month])
  const byDay = useMemo(() => {
    const m = new Map()
    occ.forEach((o) => m.set(o.date.format('YYYY-MM-DD'), [...(m.get(o.date.format('YYYY-MM-DD')) ?? []), o]))
    return m
  }, [occ])
  const grid = monthGrid(month)
  const selectedItems = byDay.get(selected.format('YYYY-MM-DD')) ?? []

  const upcoming = useMemo(() => {
    const all = allEvents.map((e) => ({ ...e, next: nextOccurrence(e.event_date, e.repeats_yearly) }))
    const anniv = nextAnniversary(couple.anniversary)
    if (anniv) all.push({ id: 'anniversary', title: anniv.years >= 1 ? `Our ${anniv.years}-year anniversary 💍` : 'Our anniversary 💍', kind: 'anniversary', next: anniv.date })
    const ms = nextMonthsary(couple.anniversary)
    if (ms) all.push({ id: 'monthsary', title: `Our ${ms.n}-month monthsary 💞`, kind: 'monthsary', next: ms.date })
    return all
      .map((e) => ({ ...e, left: daysUntil(e.next) }))
      .filter((e) => e.left >= 0)
      .sort((a, b) => a.left - b.left)
      .slice(0, 6)
  }, [allEvents, couple.anniversary])

  return (
    <div className="space-y-6">
      <Hero
        title="Our calendar"
        subtitle="Monthsaries, anniversaries, birthdays and the dates you don't want to forget."
        actions={<Button variant="white" icon={Plus} onClick={() => setEditing({})}>Add event</Button>}
      >
        {upcoming[0] && (
          <HeroChip icon={CalendarClock}>
            Next: {upcoming[0].title.replace(/ [^\w\s]+$/u, '')} · {upcoming[0].left === 0 ? 'today' : upcoming[0].left === 1 ? 'tomorrow' : `in ${upcoming[0].left} days`}
          </HeroChip>
        )}
        <HeroChip icon={CalendarHeart}>{(events.data ?? []).length} saved event{(events.data ?? []).length === 1 ? '' : 's'}</HeroChip>
      </Hero>

      {!couple.anniversary && (
        <Card className="flex flex-col items-start gap-3 bg-soft-gradient sm:flex-row sm:items-center">
          <span className="text-3xl" aria-hidden>💞</span>
          <p className="flex-1 text-sm font-semibold">Add the date you got together and every monthsary and anniversary shows up here automatically, with reminders and special challenges.</p>
          <Button as={Link} to="/pair" variant="love" size="sm">Set our anniversary</Button>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl" aria-live="polite">{month.format('MMMM YYYY')}</h2>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => { setMonth(dayjs().startOf('month')); setSelected(dayjs()) }}>Today</Button>
              <button aria-label="Previous month" onClick={() => setMonth((m) => m.subtract(1, 'month'))} className="rounded-xl p-2 hover:bg-primary-50"><ChevronLeft className="h-5 w-5" /></button>
              <button aria-label="Next month" onClick={() => setMonth((m) => m.add(1, 'month'))} className="rounded-xl p-2 hover:bg-primary-50"><ChevronRight className="h-5 w-5" /></button>
            </div>
          </div>
          {events.loading ? (
            <Skeleton className="h-80 w-full" />
          ) : (
            <div role="grid" aria-label={month.format('MMMM YYYY')}>
              <div role="row" className="mb-1 grid grid-cols-7 text-center text-xs font-extrabold text-ink-soft">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} role="columnheader" className="py-1">{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {grid.map((d) => {
                  const key = d.format('YYYY-MM-DD')
                  const items = byDay.get(key) ?? []
                  const inMonth = d.month() === month.month()
                  const isToday = d.isSame(dayjs(), 'day')
                  const isSel = d.isSame(selected, 'day')
                  return (
                    <button
                      key={key}
                      role="gridcell"
                      aria-selected={isSel}
                      aria-label={`${d.format('dddd, MMMM D')}${items.length ? `, ${items.length} event${items.length > 1 ? 's' : ''}` : ''}`}
                      onClick={() => setSelected(d)}
                      className={cn(
                        'flex min-h-14 flex-col items-center justify-start gap-0.5 rounded-xl p-1 text-sm font-bold transition-colors sm:min-h-[5.5rem] sm:items-stretch sm:p-1.5',
                        inMonth ? 'text-ink' : 'text-ink-soft/40',
                        isSel ? 'bg-primary-600 !text-white shadow-glow' : isToday ? 'bg-primary-50 ring-2 ring-primary-300' : 'hover:bg-primary-50',
                      )}
                    >
                      <span className={cn('self-center text-sm sm:self-start', isToday && !isSel && 'flex h-6 w-6 items-center justify-center rounded-full bg-primary-600 text-xs text-white')}>{d.date()}</span>
                      <span className="flex gap-0.5 sm:hidden">
                        {items.slice(0, 3).map((o) => <span key={o.key} className={cn('h-1.5 w-1.5 rounded-full', isSel ? 'bg-white' : KIND[o.kind].dot)} />)}
                      </span>
                      <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                        {items.slice(0, 2).map((o) => (
                          <span key={o.key} className={cn('truncate rounded-md px-1.5 py-0.5 text-left text-[0.68rem] font-bold leading-tight', isSel ? 'bg-white/20 text-white' : KIND[o.kind].chip)}>
                            {KIND[o.kind].icon} {o.short ?? o.title}
                          </span>
                        ))}
                        {items.length > 2 && <span className={cn('px-1 text-left text-[0.65rem] font-bold', isSel ? 'text-white/80' : 'text-ink-soft')}>+{items.length - 2} more</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-ink-soft" aria-label="Legend">
            {Object.entries(KIND).map(([k, v]) => <li key={k} className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', v.dot)} aria-hidden />{v.label}</li>)}
          </ul>

          <div className="mt-5 border-t border-primary-100 pt-4">
            <h3 className="text-base">{selected.format('dddd, MMMM D')}</h3>
            {selectedItems.length ? (
              <ul className="mt-2 space-y-2">
                {selectedItems.map((o) => (
                  <li key={o.key} className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
                    <span className="text-2xl" aria-hidden>{KIND[o.kind].icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-extrabold">{o.title}</p>
                      <p className="text-xs font-semibold text-ink-soft">{KIND[o.kind].label}{o.repeats_yearly ? ' · yearly' : ''}{o.notes ? ` · ${o.notes}` : ''}</p>
                    </div>
                    {o.synthetic ? (
                      <Button as={Link} to={o.editTo ?? '/pair'} variant="ghost" size="sm">{o.editTo === '/profile/partner' ? 'View' : 'Edit'}</Button>
                    ) : (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => setEditing(o)}>Edit</Button>
                        <button aria-label={`Delete ${o.title}`} onClick={() => setToDelete(o)} className="rounded-xl p-2 text-ink-soft hover:bg-danger-soft hover:text-danger-deep"><Trash2 className="h-4 w-4" /></button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-ink-soft">Nothing planned. <button className="font-bold text-primary-700 underline" onClick={() => setEditing({ event_date: selected.format('YYYY-MM-DD') })}>Add something</button></p>
            )}
          </div>
        </Card>

        <Card className="min-w-0">
          <h2 className="text-xl">Coming up</h2>
          {upcoming.length ? (
            <ul className="mt-3 space-y-2">
              {upcoming.map((e) => (
                <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
                  <span className={cn('flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl text-center leading-none', e.left <= 7 ? 'bg-love-gradient text-white shadow-soft' : 'bg-white text-primary-800 shadow-soft')}>
                    <span className="text-lg font-extrabold tabular-nums">{e.left === 0 ? '🎉' : e.left}</span>
                    <span className="mt-0.5 text-[0.6rem] font-bold uppercase">{e.left === 0 ? 'today' : e.left === 1 ? 'day' : 'days'}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold leading-snug"><span aria-hidden>{KIND[e.kind].icon} </span>{e.title}</p>
                    <p className="text-xs font-semibold text-ink-soft">{e.next.format('ddd, MMM D, YYYY')}</p>
                  </div>
                  <span className="sr-only">{relativeDay(e.left)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState emoji="📅" title="Nothing upcoming" description="Add an anniversary or birthday to get gentle reminders." className="mt-3 py-8" />
          )}
        </Card>
      </div>

      <EventModal open={editing !== null} onClose={() => setEditing(null)} initial={editing} onSaved={events.reload} coupleId={couple.id} userId={user.id} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        danger
        title="Delete this event?"
        description={toDelete?.title}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await deleteEvent(toDelete.id)
            setToDelete(null)
            events.reload()
          } catch (e) {
            toast.error(friendlyError(e))
          }
        }}
      />
    </div>
  )
}

export default function CalendarPage() {
  return (
    <RequireCouple feature="The calendar">
      <CalendarContent />
    </RequireCouple>
  )
}
