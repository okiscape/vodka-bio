const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
])

export function isAllowedImageMime(mimetype: string | undefined): boolean {
  if (!mimetype) return false
  return ALLOWED_IMAGE_MIME.has(mimetype.toLowerCase())
}