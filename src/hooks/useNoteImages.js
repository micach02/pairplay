import { useCallback, useEffect, useRef, useState } from 'react'
import { SIGNED_URL_LIFETIME_MS, signNoteImages } from '@/services/storage/noteImageService'

const REFRESH_BEFORE_MS = 10 * 60 * 1000      // re-sign a photo's URL when less than ten minutes of it is left

/**
 * Signed URLs for the photos in a list of notes. Only photos that have no URL yet (or are about to expire) are signed,
 * so a conversation that reloads on every new message does not re-request every picture.
 */
export function useNoteImages(notes) {
  const [urls, setUrls] = useState({})                 // { path: url }
  const signedAt = useRef({})                          // { path: ms }
  const inFlight = useRef(false)

  const paths = (notes ?? []).map((n) => n.image_path).filter(Boolean)
  const key = paths.join('|')

  const sign = useCallback(async () => {
    if (inFlight.current) return
    const now = Date.now()
    const wanted = key.split('|').filter(Boolean).filter((p) => !signedAt.current[p] || now - signedAt.current[p] > SIGNED_URL_LIFETIME_MS - REFRESH_BEFORE_MS)
    if (!wanted.length) return
    inFlight.current = true
    try {
      const fresh = await signNoteImages(wanted)
      for (const p of Object.keys(fresh)) signedAt.current[p] = now
      setUrls((u) => ({ ...u, ...fresh }))
    } catch {
      /* the next reload tries again; a missing URL just shows the placeholder */
    } finally {
      inFlight.current = false
    }
  }, [key])

  useEffect(() => {
    sign()
    const t = setInterval(sign, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [sign])

  return urls
}
