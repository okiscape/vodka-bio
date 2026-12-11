import { cache } from 'react'
import { ArticleItem } from './types'

export const getArticle = cache(async (apiurl: string, id?: string) => {
  if (!apiurl) {
    console.error('API_BASEURL is not defined')
    return { ok: false }
  }
  try {
    const res = await fetch(`${apiurl}/articles${id !== undefined ? "/" + id : ''}`, {
      next: { revalidate: 60 }
		})

		if (!res.ok) return { ok: false }

    return await res.json() as { ok: boolean; items?: ArticleItem[], item?: ArticleItem }
  } catch (err) {
    console.error('getArticle failed:', err)
    return { ok: false }
	}
})

export function isRecent(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return (now.getTime() - d.getTime()) < 6 * 60 * 60 * 1000
}
