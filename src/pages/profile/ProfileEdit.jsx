import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Camera, Check, Info, Trash2 } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'
import Input, { Select, Textarea } from '@/components/common/Input'
import { Card } from '@/components/common/Display'
import { useAuth } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import { useToast } from '@/contexts/ToastContext'
import { useDocumentTitle } from '@/hooks/useMisc'
import { uploadAvatar } from '@/services/auth/authService'
import { COVERS, FACT_FIELDS, LOVE_LANGUAGES, MOODS, coverCss } from '@/data/profile'
import { hasProfileExtras } from '@/utils/profile'
import { profileSchema } from '@/utils/validation'
import { friendlyError } from '@/utils/errors'
import { isoDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

const BASE_KEYS = ['display_name', 'preferred_name', 'bio']

function Section({ id, title, hint, children }) {
  return (
    <Card id={id} className="scroll-mt-24">
      <h2 className="text-lg">{title}</h2>
      {hint && <p className="text-sm text-ink-soft">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </Card>
  )
}

export default function ProfileEdit() {
  useDocumentTitle('Edit profile')
  const { user, profile, updateProfile } = useAuth()
  const { refresh } = useCouple()
  const toast = useToast()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const fileRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const extras = hasProfileExtras(profile)

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    values: {
      display_name: profile?.display_name ?? '',
      preferred_name: profile?.preferred_name ?? '',
      bio: profile?.bio ?? '',
      birthday: profile?.birthday ?? '',
      love_language: profile?.love_language ?? '',
      status_emoji: profile?.status_emoji ?? '',
      status_text: profile?.status_text ?? '',
      cover: profile?.cover ?? 'sunset',
      facts: Object.fromEntries(FACT_FIELDS.map((f) => [f.key, profile?.facts?.[f.key] ?? ''])),
    },
  })
  const live = watch()
  const previewName = (live.preferred_name || live.display_name || '').trim() || 'You'

  // links like /profile/edit#bio jump straight to that field
  useEffect(() => {
    if (!hash) return undefined
    const t = setTimeout(() => {
      const el = document.getElementById(hash.slice(1))
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.focus({ preventScroll: true })
    }, 120)
    return () => clearTimeout(t)
  }, [hash])

  const save = async (v) => {
    try {
      await updateProfile(extras ? v : Object.fromEntries(BASE_KEYS.map((k) => [k, v[k]])))
      await refresh()
      toast.success('Profile saved.')
      navigate('/profile')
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

  const pickMood = (m) => {
    setValue('status_emoji', m.emoji, { shouldDirty: true })
    setValue('status_text', m.text, { shouldDirty: true })
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-28">
      <div>
        <Link to="/profile" className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-sm font-extrabold text-primary-700 hover:bg-primary-50">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to my profile
        </Link>
        <h1 className="mt-2 text-3xl">Edit profile</h1>
        <p className="text-ink-soft">Everything here is shown to your partner, and only to them.</p>
      </div>

      {/* live preview */}
      <section className="overflow-hidden rounded-4xl bg-white shadow-soft" aria-label="Preview of your profile">
        <div className="h-20" style={{ backgroundImage: coverCss(live.cover) }} />
        <div className="-mt-9 flex items-end gap-3 px-5 pb-4">
          <span className="block shrink-0 rounded-full bg-white p-1 shadow-card"><Avatar name={previewName} src={profile?.avatar_url} size="lg" /></span>
          <div className="min-w-0 pb-1">
            <p className="text-[0.7rem] font-extrabold uppercase tracking-widest text-primary-600">How your partner sees you</p>
            <p className="truncate text-xl font-extrabold">{previewName}{extras && live.status_emoji ? ` ${live.status_emoji}` : ''}</p>
            <p className="line-clamp-2 text-sm text-ink-soft">{live.bio?.trim() || 'No bio yet. A short line makes you feel closer.'}</p>
          </div>
        </div>
      </section>

      {!extras && (
        <p className="flex items-start gap-2 rounded-2xl bg-warning-soft p-3 text-sm font-semibold text-warning-deep" role="note">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Birthday, mood, love language, cover and favorites unlock after a one-time database update (migration 12 in <code>supabase/migrations</code>). Your name, photo and bio work now.</span>
        </p>
      )}

      <Section id="photo" title="Photo" hint="JPG, PNG or WebP, up to 2 MB. Profile photos are visible to anyone with the link.">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={previewName} src={profile?.avatar_url} size="xl" />
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="avatar-file" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button as="label" htmlFor="avatar-file" variant="secondary" icon={Camera} loading={uploading} className="cursor-pointer">Change photo</Button>
            {profile?.avatar_url && (
              <Button variant="ghost" icon={Trash2} onClick={async () => { await updateProfile({ avatar_url: null }); await refresh() }}>Remove</Button>
            )}
          </div>
        </div>
      </Section>

      <form id="profile-form" onSubmit={handleSubmit(save)} className="space-y-5" noValidate>
        {extras && (
          <Section id="cover" title="Cover" hint="The color behind your photo. Your partner sees it too.">
            <div role="radiogroup" aria-label="Cover" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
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
                    className={cn('relative h-14 rounded-2xl ring-offset-2 transition-transform', on ? 'ring-4 ring-primary-400' : 'hover:scale-105')}
                    style={{ backgroundImage: c.css }}
                  >
                    {on && <Check className="absolute inset-0 m-auto h-5 w-5 text-white drop-shadow" aria-hidden />}
                  </button>
                )
              })}
            </div>
          </Section>
        )}

        <Section id="names" title="Names">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="display_name" label="Display name" error={errors.display_name?.message} {...register('display_name')} />
            <Input id="preferred_name" label="Nickname" hint="What your partner calls you. Shown instead of your display name." error={errors.preferred_name?.message} {...register('preferred_name')} />
          </div>
        </Section>

        <Section id="about" title="About you">
          <Textarea id="bio" label="Bio" rows={3} maxLength={280} placeholder="A line about you…" hint={`${live.bio?.length ?? 0}/280. Your partner can read this.`} error={errors.bio?.message} {...register('bio')} />
        </Section>

        {extras && (
          <>
            <Section id="mood" title="Mood" hint="Shown on your profile for 24 hours. You can also set it with one tap on your profile.">
              <ul className="flex flex-wrap gap-2" aria-label="Quick moods">
                {MOODS.map((m) => (
                  <li key={m.text}>
                    <button type="button" onClick={() => pickMood(m)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-primary-100 bg-white px-3 py-1.5 text-sm font-bold hover:bg-primary-50">
                      <span aria-hidden>{m.emoji}</span> {m.text}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-[5.5rem_1fr] gap-3">
                <Input id="status_emoji" label="Emoji" maxLength={16} error={errors.status_emoji?.message} {...register('status_emoji')} />
                <Input id="status_text" label="What's on your mind?" maxLength={80} placeholder="Missing you" error={errors.status_text?.message} {...register('status_text')} />
              </div>
              {(live.status_emoji || live.status_text) && (
                <Button variant="ghost" size="sm" onClick={() => { setValue('status_emoji', '', { shouldDirty: true }); setValue('status_text', '', { shouldDirty: true }) }}>Clear mood</Button>
              )}
            </Section>

            <Section id="details" title="Birthday & love language" hint="Your birthday appears on your shared calendar. Your love language helps your partner know how to make your day.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input id="birthday" label="Birthday" type="date" min="1900-01-01" max={isoDate()} error={errors.birthday?.message} {...register('birthday')} />
                <Select id="love_language" label="Love language" error={errors.love_language?.message} {...register('love_language')}>
                  <option value="">Not sure yet</option>
                  {LOVE_LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.emoji} {l.label}</option>)}
                </Select>
              </div>
            </Section>

            <Section id="favorites" title="Favorites" hint="Little things your partner can remember. All optional.">
              <div className="grid gap-4 sm:grid-cols-2">
                {FACT_FIELDS.map((f) => (
                  <Input key={f.key} id={f.key} label={`${f.emoji} ${f.label}`} maxLength={80} placeholder={f.placeholder} error={errors.facts?.[f.key]?.message} {...register(`facts.${f.key}`)} />
                ))}
              </div>
            </Section>
          </>
        )}
      </form>

      <p className="rounded-2xl bg-white/70 p-3 text-xs font-semibold text-ink-soft">
        Signed in as {user?.email}. Your email is private and never shown to your partner. Notifications, sounds and deleting your account are in <Link to="/settings" className="font-bold text-primary-700 underline">Settings</Link>.
      </p>

      <div role="region" aria-label="Save changes" className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-xl items-center gap-2 rounded-3xl border border-primary-200 bg-white p-3 shadow-card md:bottom-6">
        <p className="flex-1 px-2 text-sm font-extrabold">{isDirty ? 'Unsaved changes' : 'No changes yet'}</p>
        <Button variant="ghost" size="sm" onClick={() => reset()} disabled={!isDirty || isSubmitting}>Discard</Button>
        <Button size="sm" variant="love" type="submit" form="profile-form" loading={isSubmitting} disabled={!isDirty}>Save changes</Button>
      </div>
    </div>
  )
}
