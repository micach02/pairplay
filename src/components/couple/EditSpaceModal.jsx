import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check } from 'lucide-react'
import Button from '@/components/common/Button'
import Input from '@/components/common/Input'
import Modal from '@/components/common/Modal'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { COVERS } from '@/data/profile'
import { updateCouple } from '@/services/couples/coupleService'
import { coupleSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { dayjs } from '@/utils/dates'
import { cn } from '@/utils/cn'

/** Rename the space, set the anniversary, a motto and the cover. Either partner can edit; the other sees it live. */
export default function EditSpaceModal({ open, onClose }) {
  const { couple, refresh } = useCouple()
  const toast = useToast()
  const extras = 'cover' in couple                          // motto + cover need migration 14
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(coupleSchema),
    values: { name: couple.name, anniversary: couple.anniversary || '', motto: couple.motto || '', cover: couple.cover || 'sunset' },
  })
  const live = watch()

  const save = async (v) => {
    try {
      await updateCouple(couple.id, { name: v.name, anniversary: v.anniversary || null, ...(extras ? { motto: v.motto, cover: v.cover } : {}) })
      await refresh()
      toast.success('Saved. Your partner sees it too.')
      onClose()
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Edit our space" description="Either of you can change these. The other one sees it right away.">
      <form onSubmit={handleSubmit(save)} className="space-y-4" noValidate>
        <Input label="Couple name" error={errors.name?.message} {...register('name')} />
        <Input label="Anniversary" type="date" max={dayjs().format('YYYY-MM-DD')} hint="The day you got together. Powers your days together, monthsaries and anniversaries." error={errors.anniversary?.message} {...register('anniversary')} />
        {extras && (
          <>
            <Input label="Motto (optional)" maxLength={120} placeholder="Two hearts, one playground" hint={`${live.motto?.length ?? 0}/120`} error={errors.motto?.message} {...register('motto')} />
            <div>
              <p className="mb-1.5 text-sm font-bold">Cover</p>
              <div role="radiogroup" aria-label="Cover" className="grid grid-cols-6 gap-2">
                {COVERS.map((c) => {
                  const on = live.cover === c.key
                  return (
                    <button
                      key={c.key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={c.label}
                      onClick={() => setValue('cover', c.key, { shouldDirty: true })}
                      className={cn('relative h-12 rounded-xl ring-offset-2 transition-transform', on ? 'ring-4 ring-primary-400' : 'hover:scale-105')}
                      style={{ backgroundImage: c.css }}
                    >
                      {on && <Check className="absolute inset-0 m-auto h-5 w-5 text-white drop-shadow" aria-hidden />}
                    </button>
                  )
                })}
              </div>
            </div>
          </>
        )}
        {!extras && <p className="rounded-2xl bg-warning-soft p-3 text-xs font-semibold text-warning-deep">A motto and cover colors unlock after a one-time database update (migration 14).</p>}
        <div className="flex gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="love" className="flex-1" loading={isSubmitting} disabled={!isDirty}>Save changes</Button>
        </div>
      </form>
    </Modal>
  )
}
