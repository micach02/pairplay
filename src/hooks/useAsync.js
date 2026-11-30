import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Small data-loading hook. Runs `fn` on mount / when `deps` change, ignores
 * out-of-order responses, and exposes reload + setData for optimistic updates.
 */
export function useAsync(fn, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: enabled })
  const seq = useRef(0)
  const fnRef = useRef(fn)
  fnRef.current = fn

  // `keepData`: a refresh of data that is already on screen. It must never flip `loading` back on, because pages swap
  // their content for a skeleton while `loading` is true, which makes a polling page flash and drops what you are typing.
  const run = useCallback(async (keepData = false) => {
    const id = ++seq.current
    setState((s) => ({ ...s, loading: keepData && s.data !== undefined ? s.loading : true, error: null }))
    try {
      const data = await fnRef.current()
      if (id === seq.current) setState({ data, error: null, loading: false })
      return data
    } catch (error) {
      if (id === seq.current) setState((s) => ({ ...s, error, loading: false }))
      return undefined
    }
  }, [])

  useEffect(() => {
    if (enabled) run(false)                         // a new key (couple, filter…) is a real load: show the loading state
    else setState((s) => ({ ...s, loading: false }))
    return () => {
      seq.current++ // drop in-flight results after unmount / dep change
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps])

  const reload = useCallback(() => run(true), [run])           // stable identity, and quiet when data is already shown
  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), [])

  return { ...state, reload, setData }
}
