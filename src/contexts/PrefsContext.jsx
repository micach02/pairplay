import { createContext, useContext, useMemo } from 'react'
import { useLocalStorage } from '@/hooks/useMisc'

// Device-level display preferences, kept in localStorage (no backend needed, works on public pages).
const PrefsContext = createContext(null)

export function PrefsProvider({ children }) {
  const [showHints, setShowHints] = useLocalStorage('pp_hints', true) // short tips that explain local terms
  const [show18, setShow18] = useLocalStorage('pp_show18', false)     // adults-only games visible in the library
  const value = useMemo(() => ({ showHints, setShowHints, show18, setShow18 }), [showHints, setShowHints, show18, setShow18])
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

export function usePrefs() {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('usePrefs must be used inside <PrefsProvider>')
  return ctx
}
