import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/services/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { useCouple } from '@/contexts/CoupleContext'
import * as activity from '@/services/couples/activityService'

const NotificationsContext = createContext(null)

export function NotificationsProvider({ children }) {
  const { user } = useAuth()
  const { isConnected } = useCouple()
  const userId = user?.id
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!userId) return
    try {
      setItems(await activity.fetchNotifications())
    } catch (e) {
      console.error('Could not load notifications', e)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    if (!userId) {
      setItems([])
      return
    }
    load()
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'pairplay', table: 'notifications', filter: `user_id=eq.${userId}` }, () => load())
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, load])

  // Event reminders are generated lazily (and de-duplicated) when the app opens.
  useEffect(() => {
    if (isConnected) activity.syncReminders().then(load).catch(() => {})
  }, [isConnected, load])

  const value = useMemo(
    () => ({
      items,
      loading,
      unread: items.filter((n) => !n.read_at).length,
      reload: load,
      async markRead(id) {
        setItems((l) => l.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)))
        await activity.markNotificationRead(id)
      },
      async markAllRead() {
        setItems((l) => l.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })))
        await activity.markAllNotificationsRead()
      },
      async remove(id) {
        setItems((l) => l.filter((n) => n.id !== id))
        await activity.deleteNotification(id)
      },
    }),
    [items, loading, load],
  )
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useNotifications() {
  const ctx = useContext(NotificationsContext)
  if (!ctx) throw new Error('useNotifications must be used inside <NotificationsProvider>')
  return ctx
}
