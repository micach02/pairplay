/** Scale (w, h) down so the longer side is at most `max`. Never scales up. */
export function fitWithin(w, h, max) {
  const longest = Math.max(w, h)
  if (!longest || longest <= max) return { width: w, height: h, scaled: false }
  const k = max / longest
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)), scaled: true }
}

/** Should this file be re-encoded before uploading? Large phone photos are; small images and animated GIFs are not. */
export const shouldShrink = (file, { maxBytes = 1.5 * 1024 * 1024 } = {}) => file.type !== 'image/gif' && file.size > maxBytes

/**
 * Downscales a big photo (longest side `maxEdge`, JPEG/WebP) so it uploads quickly on a phone connection.
 * Anything that is already small, animated (GIF) or that the browser cannot decode is returned untouched,
 * so this never makes sending a photo fail.
 */
export async function prepareImage(file, { maxEdge = 1600, quality = 0.85, maxBytes } = {}) {
  try {
    if (!shouldShrink(file, { maxBytes })) return file
    if (typeof createImageBitmap !== 'function') return file
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })       // honours the camera's rotation
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const type = file.type === 'image/png' && file.size < 4 * 1024 * 1024 ? 'image/webp' : 'image/jpeg'
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality))
    if (!blob || blob.size >= file.size) return file                                        // not smaller: keep the original
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + ext, { type: blob.type, lastModified: Date.now() })
  } catch {
    return file
  }
}
