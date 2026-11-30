import { useCallback, useEffect, useMemo } from 'react'
import { useAsync } from '@/hooks/useAsync'
import { useToast } from '@/contexts/ToastContext'
import { addBucketItem, deleteBucketItem, listBucketItems, setBucketItemDone } from '@/services/couples/activityService'
import { friendlyError } from '@/utils/errors'

/**
 * The couple's shared bucket list. The server is the source of truth; changes are applied instantly on screen,
 * then confirmed (or rolled back) by the server. The list quietly re-syncs every 20 s and when the tab regains focus,
 * so the partner's changes show up without a refresh.
 *
 * `available` is false when the database does not have the bucket list yet (migration 14 not applied).
 */
export function useBucketList(coupleId, enabled = true) {
  const toast = useToast()
  const q = useAsync(listBucketItems, [coupleId], { enabled })
  const { reload, setData } = q

  useEffect(() => {
    if (!enabled) return undefined
    const sync = () => document.visibilityState === 'visible' && reload()
    const timer = setInterval(sync, 20000)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [enabled, reload])

  const missing = q.error && (q.error.code === 'PGRST202' || q.error.status === 404 || /could not find the function/i.test(q.error.message || ''))
  const items = useMemo(() => q.data ?? [], [q.data])

  const add = useCallback(
    async (title) => {
      try {
        const row = await addBucketItem(title)
        setData((d) => [...(d ?? []).filter((x) => x.id !== row.id), row].sort((a, b) => Number(a.done) - Number(b.done)))
        return row
      } catch (e) {
        toast.error(friendlyError(e))
        return null
      }
    },
    [setData, toast],
  )

  const toggle = useCallback(
    async (item) => {
      const done = !item.done
      setData((d) => (d ?? []).map((x) => (x.id === item.id ? { ...x, done, done_at: done ? new Date().toISOString() : null } : x)))
      try {
        await setBucketItemDone(item.id, done)
        if (done) toast.success('Ticked off! 🎉 Another one for the memory book.')
        reload()
      } catch (e) {
        toast.error(friendlyError(e))
        reload()
      }
    },
    [setData, reload, toast],
  )

  const remove = useCallback(
    async (item) => {
      setData((d) => (d ?? []).filter((x) => x.id !== item.id))
      try {
        await deleteBucketItem(item.id)
      } catch (e) {
        toast.error(friendlyError(e))
        reload()
      }
    },
    [setData, reload, toast],
  )

  return { items, loading: q.loading && !q.data, available: !missing, add, toggle, remove, reload }
}
