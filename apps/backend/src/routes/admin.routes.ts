import type { FastifyInstance } from 'fastify'
import { bearerMatchesAdmin } from '../ext/auth.js'

const CHECK_LIMIT = 30
const CHECK_WINDOW_MS = 60_000
const checkAttempts = new Map<string, number[]>()

function tooManyCheckAttempts(ip: string): boolean {
  const now = Date.now()
  const cutoff = now - CHECK_WINDOW_MS
  const recent = (checkAttempts.get(ip) ?? []).filter(t => t > cutoff)
  if (recent.length >= CHECK_LIMIT) {
    checkAttempts.set(ip, recent)
    return true
  }
  recent.push(now)
  checkAttempts.set(ip, recent)
  return false
}

async function routes(fastify: FastifyInstance) {
  fastify.get('/api/admin/check', async (request, reply) => {
    const ip = request.ip
    if (tooManyCheckAttempts(ip)) {
      return reply.status(429).send({ ok: false, message: 'Too many attempts' })
    }

    const ok = bearerMatchesAdmin(request.headers['authorization'])
    if (!ok) {
      return reply.status(401).send({ ok: false, message: 'Unauthorized' })
    }
    return { ok: true, message: 'Authenticated' }
  })
}

export default routes
