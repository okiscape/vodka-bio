import { timingSafeEqual } from 'crypto'

export function bearerMatchesAdmin(authHeader: string | undefined): boolean {
  const token = process.env.ADMIN_TOKEN
  if (!token || !authHeader) return false
  const expected = `Bearer ${token}`
  if (authHeader.length !== expected.length) return false
  try {
    return timingSafeEqual(Buffer.from(authHeader), Buffer.from(expected))
  } catch {
    return false
  }
}