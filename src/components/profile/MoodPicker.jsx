import { useState } from 'react'
import { X } from 'lucide-react'
import { Card } from '@/components/common/Display'
import { MoodBubble } from '@/components/profile/ProfileBanner'
import { MOODS } from '@/data/profile'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { activeStatus } from '@/utils/profile'
import { friendlyError } from '@/utils/errors'
import { cn } from '@/utils/cn'

/** One-tap mood. Your partner sees it on your profile for 24 hours. */
export default function MoodPicker() {
  const { profile, updateProfile } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const current = activeStatus(profile)

  const set = async (mood) => {
    setBusy(true)
    try {
      await updateProfile({ status_emoji: mood?.emoji ?? '', status_text: mood?.text ?? '' })
      toast.success(mood ? `Mood set: ${mood.text}` : 'Mood cleared.')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card aria-label="Your mood">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg">How are you feeling?</h2>
          <p className="text-xs text-ink-soft">Your partner sees this on your profile for 24 hours.</p>
        </div>
        {current && (
          <button type="button" onClick={() => set(null)} disabled={busy} className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-bold text-ink-soft hover:bg-primary-50 disabled:opacity-50">
            <X className="h-3.5 w-3.5" aria-hidden /> Clear
          </button>
        )}
      </div>
      {current && <MoodBubble status={current} className="mt-3" />}
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Pick a mood">
        {MOODS.map((m) => {
          const on = current?.text === m.text && current?.emoji === m.emoji
          return (
            <li key={m.text}>
              <button
                type="button"
                disabled={busy}
                aria-pressed={on}
                onClick={() => set(m)}
                className={cn(
                  'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold transition-colors disabled:opacity-60',
                  on ? 'border-primary-500 bg-primary-600 text-white shadow-glow' : 'border-primary-100 bg-white text-ink hover:bg-primary-50',
                )}
              >
                <span aria-hidden>{m.emoji}</span> {m.text}
              </button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
