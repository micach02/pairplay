import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@/services/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import * as couples from '@/services/couples/coupleService'

const CoupleContext = createContext(null)

/**
 * Pairing status: not_connected | invitation_pending | connected
 * Presence (partner online/offline) comes from a private Realtime channel
 * `couple:<id>` that only the two members are authorised to join.
 */
export function CoupleProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id
  const [couple, setCouple] = useState(null)
  const [loading, setLoading] = useState(true)
  const [onlineIds, setOnlineIds] = useState([])
  const reqSeq = useRef(0)

  const refresh = useCallback(async () => {
    if (!userId) return null
    const seq = ++reqSeq.current
    try {
      const next = await couples.fetchCouple(userId)
      if (seq === reqSeq.current) setCouple(next)
      return next
    } catch (e) {
      console.error('Could not load couple', e)
      return null
    } finally {
      if (seq === reqSeq.current) setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setCouple(null)
      setLoading(false)
      return
    }
    setLoading(true)
    refresh()
  }, [userId, refresh])

  // While waiting for the partner to accept, also poll gently: a safety net if the realtime socket is blocked.
  const pending = couple?.status === 'pending'
  useEffect(() => {
    if (!pending) return
    const t = setInterval(() => document.visibilityState === 'visible' && refresh(), 5000)
    return () => clearInterval(t)
  }, [pending, refresh])

  const coupleId = couple?.id
  useEffect(() => {
    if (!coupleId || !userId) {
      setOnlineIds([])
      return
    }
    const channel = supabase.channel(`couple:${coupleId}`, { config: { private: true, presence: { key: userId } } })
    channel
      .on('postgres_changes', { event: '*', schema: 'pairplay', table: 'couple_members', filter: `couple_id=eq.${coupleId}` }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'pairplay', table: 'couples', filter: `id=eq.${coupleId}` }, () => refresh())
      .on('presence', { event: 'sync' }, () => setOnlineIds(Object.keys(channel.presenceState())))
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') channel.track({ at: Date.now() })
      })
    // Re-check when the tab regains focus (covers missed realtime events).
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(channel)
    }
  }, [coupleId, userId, refresh])

  const value = useMemo(() => {
    const partner = couple?.members?.find((m) => m.id !== userId) ?? null
    const me = couple?.members?.find((m) => m.id === userId) ?? null
    let status = 'not_connected'
    if (couple?.status === 'active' && partner) status = 'connected'
    else if (couple) status = 'invitation_pending'
    const partnerOnline = Boolean(partner && onlineIds.includes(partner.id))
    return {
      couple,
      loading,
      status,
      partner,
      me,
      partnerOnline,
      isConnected: status === 'connected',
      refresh,
      async create(name) {
        await couples.createCouple(name)
        await couples.createInvitation()
        return refresh()
      },
      async newInvitation() {
        await couples.createInvitation()
        return refresh()
      },
      async cancelInvitation() {
        await couples.revokeInvitation()
        return refresh()
      },
      async accept(code) {
        await couples.acceptInvitation(code)
        return refresh()
      },
      async unlink(eraseShared) {
        await couples.unlinkCouple(eraseShared)
        setCouple(null)
      },
      async rename(patch) {
        await couples.updateCouple(couple.id, patch)
        return refresh()
      },
    }
  }, [couple, loading, onlineIds, userId, refresh])

  return <CoupleContext.Provider value={value}>{children}</CoupleContext.Provider>
}

export function useCouple() {
  const ctx = useContext(CoupleContext)
  if (!ctx) throw new Error('useCouple must be used inside <CoupleProvider>')
  return ctx
}

/** Human label for the pairing status chip */
export function statusLabel(status, partnerOnline) {
  if (status === 'connected') return partnerOnline ? 'Partner online' : 'Partner offline'
  if (status === 'invitation_pending') return 'Invitation pending'
  return 'Not connected'
}
