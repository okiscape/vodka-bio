import type { FastifyInstance } from 'fastify'
import { query } from '../db/index.js'
import { validateOptionalUrl } from '../ext/urls.js'

interface RatingBody {
  title?: string
  scores?: { name: string; value: number; max?: number }[]
  banner?: string
	summary?: string
  tags?: string[]
  description?: string
}

async function routes(fastify: FastifyInstance) {
  fastify.get('/api/ratings', async (request, reply) => {
    const result = await query(
      'SELECT id, title, banner, summary, scores, description, tags, created_at, updated_at FROM ratings ORDER BY created_at DESC'
    )
    return { ok: true, items: result.rows }
  })

  fastify.get<{ Params: { id: string } }>(
    '/api/ratings/:id',
    async (request, reply) => {
      const { id } = request.params
    const result = await query(
      'SELECT id, title, scores, banner, summary, description, created_at, updated_at, tags FROM ratings WHERE id = $1',
      [id]
    )
      if (result.rows.length === 0) {
        return reply.status(404).send({ ok: false, message: 'Not found' })
      }
      return { ok: true, item: result.rows[0] }
    }
  )

  fastify.post('/api/ratings', async (request, reply) => {
    const body = request.body as RatingBody
    if (!body.title) {
      return reply.status(400).send({ ok: false, message: 'title is required' })
    }

    let banner: string | null = null
    try {
      banner = validateOptionalUrl(body.banner ?? null, 'banner') as string | null
    } catch (err) {
      return reply.status(400).send({ ok: false, message: err instanceof Error ? err.message : 'Invalid banner URL' })
    }

    const result = await query(
      `INSERT INTO ratings (title, scores, banner, summary, description, tags)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, scores, banner, summary, description, created_at, updated_at, tags`,
      [body.title, JSON.stringify(body.scores ?? []), banner, body.summary ?? null, body.description ?? null, body.tags ?? null]
    )

    return { ok: true, saved: result.rows[0] }
  })

  fastify.patch<{ Params: { id: string } }>(
    '/api/ratings/:id',
    async (request, reply) => {
      const { id } = request.params
      const body = request.body as RatingBody

      const existing = await query(
        'SELECT id, title, scores, banner, tags, summary, description FROM ratings WHERE id = $1',
        [id]
      )
      if (existing.rows.length === 0) {
        return reply.status(404).send({ ok: false, message: 'Not found' })
      }

      const cur = existing.rows[0]
      const title = body.title ?? cur.title
      const scores = JSON.stringify(body.scores ?? cur.scores)
      let banner = cur.banner as string | null
      if (body.banner !== undefined) {
        try {
          banner = validateOptionalUrl(body.banner, 'banner') as string | null
        } catch (err) {
          return reply.status(400).send({ ok: false, message: err instanceof Error ? err.message : 'Invalid banner URL' })
        }
      }
      const summary = body.summary !== undefined ? body.summary : cur.summary
      const tags = body.tags !== undefined ? body.tags : cur.tags
      const description = body.description !== undefined ? body.description : cur.description

      const result = await query(
        `UPDATE ratings SET title = $1, scores = $2, banner = $3, summary = $4, description = $5, updated_at = NOW(), tags = $7
         WHERE id = $6
         RETURNING id, title, scores, banner, summary, description, created_at, updated_at, tags`,
        [title, scores, banner, summary, description, id, tags]
      )

      return { ok: true, saved: result.rows[0] }
    }
  )

  fastify.delete<{ Params: { id: string } }>(
    '/api/ratings/:id',
    async (request, reply) => {
      const { id } = request.params
      const result = await query(
        'DELETE FROM ratings WHERE id = $1 RETURNING id',
        [id]
      )
      if (result.rows.length === 0) {
        return reply.status(404).send({ ok: false, message: 'Not found' })
      }
      return { ok: true, message: `Rating ${id} deleted` }
    }
  )
}

export default routes
