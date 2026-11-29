import { createContext, useCallback, useContext, useMemo } from 'react'
import { useLocalStorage } from '@/hooks/useMisc'
import { DEFAULT_LANG, translate } from '@/data/strings'

// Device-level display preferences. Kept in localStorage (no backend needed, works on public pages).
const PrefsContext = createContext(null)

export function PrefsProvider({ children }) {
  const [lang, setLang] = useLocalStorage('pp_lang', DEFAULT_LANG)       // 'en' | 'ceb'
  const [showHints, setShowHints] = useLocalStorage('pp_hints', true)     // English hints under Bisaya questions
  const [show18, setShow18] = useLocalStorage('pp_show18', false)         // adults-only games visible in the library

  const t = useCallback((key, fallback) => translate(lang, key, fallback), [lang])
  const value = useMemo(() => ({ lang, setLang, showHints, setShowHints, show18, setShow18, t }), [lang, setLang, showHints, setShowHints, show18, setShow18, t])
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>
}

export function usePrefs() {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('usePrefs must be used inside <PrefsProvider>')
  return ctx
}

/** const t = useT();  t('room.next') -> "Next question" | "Sunod nga pangutana" */
export const useT = () => usePrefs().t
