import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Trash2, User } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Input, { Textarea } from '@/components/common/Input'
import { Card, PageHeader } from '@/components/common/Display'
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
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    values: { display_name: profile?.display_name ?? '', preferred_name: profile?.preferred_name ?? '', bio: profile?.bio ?? '' },
  })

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
      <PageHeader icon={User} title="Your profile" subtitle="How you appear to your partner." />

      <Card className="flex flex-col items-center gap-4 sm:flex-row">
        <Avatar name={shownName(profile)} src={profile?.avatar_url} size="xl" />
        <div className="text-center sm:text-left">
          <p className="text-xl font-extrabold">{shownName(profile)}</p>
          <p className="text-sm text-ink-soft">{user?.email}</p>
          <p className="text-xs text-ink-soft">Member since {formatDate(profile?.created_at)}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="avatar-file" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button as="label" htmlFor="avatar-file" variant="secondary" size="sm" icon={Camera} loading={uploading} className="cursor-pointer">
              Change photo
            </Button>
            {profile?.avatar_url && (
              <Button variant="ghost" size="sm" icon={Trash2} onClick={async () => { await updateProfile({ avatar_url: null }); await refresh() }}>
                Remove
              </Button>
            )}
          </div>
          <p className="mt-2 text-xs text-ink-soft">JPG, PNG or WebP, up to 2 MB. Profile photos are visible to anyone with the link.</p>
        </div>
      </Card>

      <Card>
        <form onSubmit={handleSubmit(save)} className="space-y-4" noValidate>
          <Input label="Display name" error={errors.display_name?.message} {...register('display_name')} />
          <Input label="Preferred name" hint="What your partner calls you. Shown instead of your display name." error={errors.preferred_name?.message} {...register('preferred_name')} />
          <Textarea label="About you" rows={3} maxLength={280} placeholder="A line about you…" error={errors.bio?.message} {...register('bio')} />
          <Input label="Email" value={user?.email ?? ''} readOnly disabled hint="Your email is managed through sign-in." />
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>Save profile</Button>
        </form>
      </Card>

      {couple && (
        <Card>
          <h2 className="text-lg">Couple</h2>
          <p className="mt-1 text-sm text-ink-soft">{couple.name} · {partner ? `with ${shownName(partner)}` : 'waiting for your partner'}</p>
        </Card>
      )}
    </div>
  )
}
