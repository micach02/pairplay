import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth, shownName } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import * as rooms from '@/services/multiplayer/roomService'
import { deriveRoom } from '@/utils/room'
import { friendlyError, errorCode } from '@/utils/errors'

const FATAL = new Set(['not_authorized', 'not_authenticated'])

/**
 * Live room state.
 *
 *  - PostgreSQL is the source of truth: every change event triggers a re-fetch of
 *    the authoritative snapshot (get_room_state), so the UI can never drift.
 *  - Realtime = postgres_changes + presence + broadcast on one private channel.
 *  - Reconnection: when the socket drops we poll, and when it is back (or the tab
 *    regains focus / the network returns) we re-sync immediately.
 */
export function useRoom(roomId) {
  const { user, profile } = useAuth()
  const toast = useToast()
  const [state, setState] = useState(null)
  const [fatal, setFatal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [connection, setConnection] = useState('connecting') // connecting | live | offline
  const [onlineIds, setOnlineIds] = useState([])
  const [reactions, setReactions] = useState([])
  const [busy, setBusy] = useState(false)
  const [chatTick, setChatTick] = useState(0)            // bumps when a chat message is stored (see useRoomChat)

  const channelRef = useRef(null)
  const seqRef = useRef({ issued: 0, applied: 0 })
  const timerRef = useRef(null)
  const offsetRef = useRef(0)
  const connRef = useRef('connecting')
  connRef.current = connection

  const refresh = useCallback(async () => {
    if (!roomId) return
    const mySeq = ++seqRef.current.issued
    try {
      const next = await rooms.getRoomState(roomId)
      if (mySeq < seqRef.current.applied) return // an older response finished late; ignore it
      seqRef.current.applied = mySeq
      offsetRef.current = new Date(next.server_time).getTime() - Date.now()
      setState(next)
      setFatal(null)
    } catch (e) {
      if (FATAL.has(errorCode(e))) setFatal(e)
      // transient network errors: keep the last good state, polling will retry
    } finally {
      setLoading(false)
    }
  }, [roomId])

  const scheduleRefresh = useCallback(() => {
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(refresh, 120)
  }, [refresh])

  // Channel lifecycle
  useEffect(() => {
    if (!roomId || !user) return
    setLoading(true)
    setConnection('connecting')
    refresh()

    const ch = rooms.openRoomChannel(roomId, {
      presenceMeta: { userId: user.id, name: shownName(profile) },
      onChange: (table) => (table === 'room_messages' ? setChatTick((n) => n + 1) : scheduleRefresh()),
      onPresence: setOnlineIds,
      onStatus: (status) => {
        if (status === 'SUBSCRIBED') {
          setConnection('live')
          refresh() // catch up on anything missed while disconnected
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnection('offline')
        }
      },
      onReaction: (payload) => {
        setReactions((r) => [...r.slice(-12), payload])
        setTimeout(() => setReactions((r) => r.filter((x) => x.id !== payload.id)), 2600)
      },
    })
    channelRef.current = ch
    return () => {
      clearTimeout(timerRef.current)
      ch.close()
      channelRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, user?.id])

  // Safety net: poll (fast when offline, slow when live) and re-sync on focus / network return.
  useEffect(() => {
    if (!roomId) return
    const tick = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const interval = setInterval(tick, connection === 'live' ? 15000 : 3000)
    const resync = () => document.visibilityState === 'visible' && refresh()
    window.addEventListener('online', resync)
    window.addEventListener('focus', resync)
    document.addEventListener('visibilitychange', resync)
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', resync)
      window.removeEventListener('focus', resync)
      document.removeEventListener('visibilitychange', resync)
    }
  }, [roomId, connection, refresh])

  const derived = useMemo(() => deriveRoom(state), [state])

  /** Run a server action; always re-sync afterwards (the server may know better than us). */
  const act = useCallback(
    async (fn, { quiet = false } = {}) => {
      setBusy(true)
      try {
        const res = await fn()
        await refresh()
        return res ?? true
      } catch (e) {
        if (!quiet) toast.error(friendlyError(e))
        await refresh()
        return null
      } finally {
        setBusy(false)
      }
    },
    [refresh, toast],
  )

  const actions = useMemo(
    () => ({
      refresh,
      setReady: (ready) => act(() => rooms.setReady(roomId, ready)),
      start: () => act(() => rooms.startGame(roomId)),
      cancel: () => act(() => rooms.cancelRoom(roomId)),
      leave: () => rooms.leaveRoom(roomId),
      submit: (payload) => act(() => rooms.submitAnswer(payload)),
      judge: (roundId, matched) => act(() => rooms.judgeRound(roundId, matched)),
      skip: (roundId) => act(() => rooms.skipRound(roundId)),
      advance: (fromRound, { quiet = false } = {}) => act(() => rooms.advanceRound(roomId, fromRound), { quiet }),
      resolveTimeout: (roundId) => act(() => rooms.resolveTimeout(roundId), { quiet: true }),
      tdPick: (roundId, kind) => act(() => rooms.truthDarePick(roundId, kind)),
      tdRespond: (roundId, action) => act(() => rooms.truthDareRespond(roundId, action)),
      react: (emoji) => channelRef.current?.sendReaction(emoji, user?.id),
    }),
    [act, refresh, roomId, user?.id],
  )

  return {
    state,
    d: derived,
    loading,
    fatal,
    connection,
    busy,
    onlineIds,
    reactions,
    chatTick,
    serverOffsetMs: offsetRef.current,
    actions,
  }
}
