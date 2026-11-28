import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { fetchSettings, updateSettings } from '@/services/auth/authService'
import { setSoundEnabled } from '@/utils/sound'

const SettingsContext = createContext(null)

const DEFAULTS = {
  notify_game_invites: true,
  notify_love_notes: true,
  notify_daily_question: true,
  notify_event_reminders: true,
  notify_streak: false,
  sound_effects: true,
}

export function SettingsProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id
  const [settings, setSettings] = useState(DEFAULTS)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!userId) return
    let active = true
    fetchSettings(userId)
      .then((s) => {
        if (!active) return
        setSettings({ ...DEFAULTS, ...s })
        setSoundEnabled(s.sound_effects)
        setLoaded(true)
      })
      .catch((e) => console.error('Could not load settings', e))
    return () => {
      active = false
    }
  }, [userId])

  const update = useCallback(
    async (patch) => {
      const prev = settings
      setSettings({ ...settings, ...patch }) // optimistic
      if ('sound_effects' in patch) setSoundEnabled(patch.sound_effects)
      try {
        await updateSettings(userId, patch)
      } catch (e) {
        setSettings(prev)
        setSoundEnabled(prev.sound_effects)
        throw e
      }
    },
    [settings, userId],
  )

  const value = useMemo(() => ({ settings, loaded, update }), [settings, loaded, update])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>')
  return ctx
}
