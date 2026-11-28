/** Path the app is served from: '' at a domain root, '/pairplay' on a GitHub Pages project site. */
export const basePath = () => import.meta.env.BASE_URL.replace(/\/+$/, '')

/** Public base URL (including any sub-path) used for invitation links and auth redirects. */
export function siteUrl() {
  const configured = import.meta.env.VITE_SITE_URL
  const base = configured && /^https?:\/\//.test(configured) ? configured : window.location.origin + basePath()
  return base.replace(/\/+$/, '')
}
