import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocalStorage } from '@/hooks/useMisc'
import { listRoomMessages, sendRoomMessage } from '@/services/multiplayer/roomService'
import { errorCode } from '@/utils/errors'

const FATAL = new Set(['not_authorized', 'not_authenticated'])

/**
 * The room's chat. The server is the source of truth (list_room_messages); a realtime change event (`tick`)
 * or a gentle poll triggers a re-fetch, and sending appends the stored row straight away.
 *
 *  - `available` is false when the database has no chat yet (migration 13 not run): the room then says so.
 *  - `open` = the whole conversation is on screen (side panel or sheet); everything counts as read while it is.
 *  - `unread` counts partner messages newer than that (remembered per room on this device). Replying also marks read.
 */
export function useRoomChat({ roomId, userId, tick, connection, open, enabled = true }) {
  const [messages, setMessages] = useState([])
  const [available, setAvailable] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [seenAt, setSeenAt] = useLocalStorage(`pp_chat_seen_${roomId}`, 0)
  const seq = useRef({ issued: 0, applied: 0 })

  const load = useCallback(async () => {
    if (!roomId || !enabled) return
    const mine = ++seq.current.issued
    try {
      const rows = await listRoomMessages(roomId)
      if (mine < seq.current.applied) return
      seq.current.applied = mine
      setMessages((prev) => {
        // keep any message we just sent that the list has not caught up with yet
        const ids = new Set(rows.map((r) => r.id))
        const pending = prev.filter((m) => !ids.has(m.id) && Date.now() - new Date(m.created_at).getTime() < 5000)
        return pending.length ? [...rows, ...pending] : rows
      })
      setAvailable(true)
      setLoaded(true)
    } catch (e) {
      const code = errorCode(e)
      if (FATAL.has(code)) return
      // no such function: the chat migration has not been applied yet
      if (e?.code === 'PGRST202' || e?.status === 404 || /could not find the function|does not exist/i.test(e?.message || '')) setAvailable(false)
    }
  }, [roomId, enabled])

  useEffect(() => {
    load()
  }, [load, tick])

  useEffect(() => {
    if (!roomId || !enabled) return undefined
    const every = connection === 'live' ? (open ? 8000 : 20000) : 3000
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), every)
    const resync = () => document.visibilityState === 'visible' && load()
    window.addEventListener('focus', resync)
    document.addEventListener('visibilitychange', resync)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', resync)
      document.removeEventListener('visibilitychange', resync)
    }
  }, [roomId, enabled, connection, open, load])

  const send = useCallback(
    async (body) => {
      const row = await sendRoomMessage(roomId, body)
      setMessages((m) => (m.some((x) => x.id === row.id) ? m : [...m, row]))
      setSeenAt((seen) => Math.max(seen, new Date(row.created_at).getTime()))      // you replied, so you have read up to here
      return row
    },
    [roomId, setSeenAt],
  )

  const latest = messages.length ? new Date(messages[messages.length - 1].created_at).getTime() : 0
  const unreadList = useMemo(() => messages.filter((m) => m.sender_id !== userId && new Date(m.created_at).getTime() > seenAt), [messages, userId, seenAt])
  // while the chat is open everything counts as read
  useEffect(() => {
    if (open && latest > seenAt) setSeenAt(latest)
  }, [open, latest, seenAt, setSeenAt])

  return { messages, loaded, available, send, unread: open ? 0 : unreadList.length, lastUnread: open ? null : unreadList[unreadList.length - 1] ?? null }
}
