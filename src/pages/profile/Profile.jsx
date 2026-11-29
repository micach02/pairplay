import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays, Camera, Eye, Heart, Mail, Trash2 } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Input, { Textarea } from '@/components/common/Input'
import { Card } from '@/components/common/Display'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'
import { uploadAvatar } from '@/services/auth/authService'
import { profileSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { formatDate } from '@/utils/dates'

export default function Profile() {
  useDocumentTitle('Profile')
  const { user, profile, updateProfile } = useAuth()
  const { couple, partner, refresh } = useCouple()
  const toast = useToast()
  const fileRef = useRef(null)
  const [uploading, setUploading] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    values: { display_name: profile?.display_name ?? '', preferred_name: profile?.preferred_name ?? '', bio: profile?.bio ?? '' },
  })
  const live = watch()
  const previewName = (live.preferred_name || live.display_name || '').trim() || 'You'

  const save = async (v) => {
    try {
      await updateProfile(v)
      await refresh()
      toast.success('Profile saved.')
    } catch (e) {
      toast.error(friendlyError(e))
    }
  }

  const onFile = async (file) => {
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadAvatar(user.id, file)
      await updateProfile({ avatar_url: url })
      await refresh()
      toast.success('Photo updated.')
    } catch (e) {
      toast.error(friendlyError(e, e.message))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="overflow-hidden rounded-4xl bg-white shadow-soft" aria-label="Your profile">
        <div className="relative h-28 overflow-hidden bg-brand-gradient sm:h-32">
          <div className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-white/10" aria-hidden />
          <div className="pointer-events-none absolute -bottom-12 left-1/4 h-32 w-32 rounded-full bg-blush-400/30" aria-hidden />
        </div>
        <div className="-mt-12 flex flex-wrap items-end gap-4 px-6 pb-6">
          <div className="relative shrink-0">
            <span className="block rounded-full bg-white p-1 shadow-card">
              <Avatar name={shownName(profile)} src={profile?.avatar_url} size="xl" />
            </span>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="avatar-file" onChange={(e) => onFile(e.target.files?.[0])} />
            <label htmlFor="avatar-file" className="absolute bottom-1 right-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-primary-600 text-white shadow-glow hover:bg-primary-700 focus-within:ring-4 focus-within:ring-primary-200" title="Change photo" aria-label="Change photo">
              <Camera className="h-4 w-4" aria-hidden />
            </label>
          </div>
          <div className="min-w-0 flex-1 pt-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-primary-600">Your profile</p>
            <h1 className="truncate text-3xl">{shownName(profile)}</h1>
            <p className="mt-0.5 text-sm text-ink-soft">How you appear to your partner.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button as="label" htmlFor="avatar-file" variant="secondary" size="sm" icon={Camera} loading={uploading} className="cursor-pointer">
              Change photo
            </Button>
            {profile?.avatar_url && (
              <Button variant="ghost" size="sm" icon={Trash2} onClick={async () => { await updateProfile({ avatar_url: null }); await refresh() }}>
                Remove
              </Button>
            )}
          </div>
        </div>
        <ul className="flex flex-wrap gap-2 border-t border-primary-100 px-6 py-4 text-xs font-bold text-ink-soft">
          <li className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5"><Mail className="h-3.5 w-3.5" aria-hidden /> {user?.email}</li>
          <li className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-3 py-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Member since {formatDate(profile?.created_at)}</li>
          {couple && <li className="inline-flex items-center gap-1.5 rounded-full bg-blush-50 px-3 py-1.5 text-blush-700"><Heart className="h-3.5 w-3.5" aria-hidden /> {couple.name}{partner ? ` · with ${shownName(partner)}` : ' · waiting for your partner'}</li>}
        </ul>
        <p className="px-6 pb-4 text-xs text-ink-soft">JPG, PNG or WebP, up to 2 MB. Profile photos are visible to anyone with the link.</p>
      </section>

      <Card>
        <h2 className="text-lg">Your details</h2>
        <form onSubmit={handleSubmit(save)} className="mt-4 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Display name" error={errors.display_name?.message} {...register('display_name')} />
            <Input label="Preferred name" hint="What your partner calls you. Shown instead of your display name." error={errors.preferred_name?.message} {...register('preferred_name')} />
          </div>
          <Textarea label="About you" rows={3} maxLength={280} placeholder="A line about you…" error={errors.bio?.message} {...register('bio')} />
          <Input label="Email" value={user?.email ?? ''} readOnly disabled hint="Your email is managed through sign-in." />
          <div className="flex items-center gap-3">
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>Save profile</Button>
            {isDirty && <span className="text-xs font-bold text-warning-deep">You have unsaved changes</span>}
          </div>
        </form>
      </Card>

      <Card className="bg-soft-gradient">
        <h2 className="flex items-center gap-2 text-lg"><Eye className="h-5 w-5 text-primary-600" aria-hidden /> How your partner sees you</h2>
        <div className="mt-3 flex items-center gap-3 rounded-3xl bg-white p-4 shadow-soft">
          <Avatar name={previewName} src={profile?.avatar_url} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold">{previewName}</p>
            <p className="line-clamp-2 text-sm text-ink-soft">{live.bio?.trim() || 'No bio yet. A short line makes you feel closer.'}</p>
          </div>
        </div>
      </Card>

      {couple && (
        <Link to="/pair" className="flex items-center justify-between gap-3 rounded-3xl border border-primary-100 bg-white p-4 shadow-soft hover:bg-primary-50/50">
          <span>
            <span className="block font-extrabold">Couple space</span>
            <span className="block text-sm text-ink-soft">{couple.name} · {partner ? `with ${shownName(partner)}` : 'waiting for your partner'}</span>
          </span>
          <span className="text-sm font-bold text-primary-700">Manage →</span>
        </Link>
      )}
    </div>
  )
}
