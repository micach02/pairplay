/**
 * Supabase project URL, tolerant of a common copy/paste mistake: the dashboard also shows
 * ".../rest/v1/" (the REST endpoint). supabase-js adds those paths itself, so keeping only
 * the origin avoids doubled "/rest/v1/rest/v1" 404s and a broken realtime websocket.
 */
export function normalizeSupabaseUrl(raw) {
  try {
    return new URL(String(raw).trim()).origin
  } catch {
    return String(raw ?? '').trim()
  }
}

/** Path the app is served from: '' at a domain root, '/pairplay' on a GitHub Pages project site. */
export const basePath = () => import.meta.env.BASE_URL.replace(/\/+$/, '')

/** Public base URL (including any sub-path) used for invitation links and auth redirects. */
export function siteUrl() {
  const configured = import.meta.env.VITE_SITE_URL
  const base = configured && /^https?:\/\//.test(configured) ? configured : window.location.origin + basePath()
  return base.replace(/\/+$/, '')
}
