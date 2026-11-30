const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

export function isAllowedHttpUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return false
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return false
  if (parsed.protocol === 'mailto:') return true
  if (!parsed.hostname) return false
  return true
}

export function validateOptionalUrl(
  url: string | null | undefined,
  fieldName: string
): string | null | undefined {
  if (url === undefined) return undefined
  if (url === null || url === '') return null
  if (!isAllowedHttpUrl(url)) {
    throw new Error(`${fieldName} must be an http(s) or mailto URL`)
  }
  return url.trim()
}