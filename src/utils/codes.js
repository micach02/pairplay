// Invitation and room code helpers (codes themselves are generated server-side).
const INVITE_RE = /^[A-HJ-NP-Z2-9]{8}$/
const ROOM_RE = /^[A-HJ-NP-Z2-9]{6}$/

export const normalizeCode = (value = '') => String(value).toUpperCase().replace(/[^A-Z0-9]/g, '')
export const isValidInviteCode = (value) => INVITE_RE.test(normalizeCode(value))
export const isValidRoomCode = (value) => ROOM_RE.test(normalizeCode(value))

/** Accepts a bare code OR a pasted link such as https://site/join/ABCD2345 */
export function extractCode(input = '') {
  const text = String(input).trim()
  const m = text.match(/\/(?:join|room)\/([A-Za-z0-9]+)/)
  return normalizeCode(m ? m[1] : text)
}

export const inviteUrl = (base, code) => `${base}/join/${normalizeCode(code)}`
export const roomUrl = (base, code) => `${base}/room/${normalizeCode(code)}`

/** Split a code into two balanced halves for display: "ABCD2345" -> "ABCD 2345", "K7M2PQ" -> "K7M 2PQ" */
export function prettyCode(code = '') {
  const c = normalizeCode(code)
  const half = Math.ceil(c.length / 2)
  return c.length > 4 ? `${c.slice(0, half)} ${c.slice(half)}` : c
}
