import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/services/supabase/client'
import * as auth from '@/services/auth/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = still loading
  const [profile, setProfile] = useState(null)
  const [recovery, setRecovery] = useState(false)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => active && setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // Keep this callback synchronous: awaiting Supabase calls in here can deadlock.
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') {
        setProfile(null)
        setRecovery(false)
      }
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user?.id
  useEffect(() => {
    if (!userId) return
    let active = true
    auth
      .fetchProfile(userId)
      .then((p) => active && setProfile(p))
      .catch((e) => console.error('Could not load profile', e))
    return () => {
      active = false
    }
  }, [userId])

  const updateProfile = useCallback(
    async (patch) => {
      const next = await auth.updateProfile(userId, patch)
      setProfile(next)
      return next
    },
    [userId],
  )

  const refreshProfile = useCallback(async () => {
    if (userId) setProfile(await auth.fetchProfile(userId))
  }, [userId])

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading: session === undefined,
      isAdmin: profile?.role === 'admin',
      emailVerified: Boolean(session?.user?.email_confirmed_at),
      recovery,
      clearRecovery: () => setRecovery(false),
      updateProfile,
      refreshProfile,
      signOut: auth.signOut,
    }),
    [session, profile, recovery, updateProfile, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** Name to show for a profile: preferred name wins. */
export const shownName = (p) => p?.preferred_name || p?.display_name || 'Friend'
