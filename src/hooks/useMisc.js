import { useEffect, useState } from 'react'

export function useDebounce(value, delay = 250) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}

export function useDocumentTitle(title) {
  useEffect(() => {
    const prev = document.title
    document.title = title ? `${title} · PairPlay` : 'PairPlay — Two hearts, one playground'
    return () => {
      document.title = prev
    }
  }, [title])
}

export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : JSON.parse(raw)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* storage may be unavailable (private mode) */
    }
  }, [key, value])
  return [value, setValue]
}

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(query).matches))
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    onChange()
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}

/** Seconds remaining until `deadline` (ISO string), corrected by the server clock offset. */
export function useCountdown(deadline, offsetMs = 0) {
  const target = deadline ? new Date(deadline).getTime() : null
  const calc = () => (target ? Math.max(0, Math.ceil((target - (Date.now() + offsetMs)) / 1000)) : null)
  const [left, setLeft] = useState(calc)
  useEffect(() => {
    setLeft(calc())
    if (!target) return
    const t = setInterval(() => setLeft(calc()), 250)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, offsetMs])
  return left
}
