import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { listFavoriteGameIds, setFavoriteGame } from '@/services/games/gameService'
import { friendlyError } from '@/utils/errors'

/** Favourite games for the signed-in user, with optimistic toggling. */
export function useFavorites() {
  const { user } = useAuth()
  const toast = useToast()
  const [ids, setIds] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    let active = true
    listFavoriteGameIds(user.id)
      .then((r) => active && setIds(r))
      .catch(() => {})
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [user])

  const set = useMemo(() => new Set(ids), [ids])

  const toggle = useCallback(
    async (gameId) => {
      const on = !set.has(gameId)
      setIds((cur) => (on ? [...cur, gameId] : cur.filter((x) => x !== gameId)))
      try {
        await setFavoriteGame(user.id, gameId, on)
      } catch (e) {
        setIds((cur) => (on ? cur.filter((x) => x !== gameId) : [...cur, gameId]))
        toast.error(friendlyError(e))
      }
    },
    [set, user, toast],
  )

  return { ids, set, loading, toggle, isFavorite: (id) => set.has(id) }
}
