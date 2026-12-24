import { cache } from 'react'
import { QuestionnaireItem } from './types'

export const getQns = cache(async (apiurl: string, id?: string) => {
  if (!apiurl) {
    console.error('API_BASEURL is not defined')
    return { ok: false }
  }
  try {
    const res = await fetch(`${apiurl}/questionnaires${id !== undefined ? '/' + id : ''}`, {
      next: { revalidate: 60 },
    })

    if (!res.ok) return { ok: false }

    return (await res.json()) as {
      ok: boolean
      items?: QuestionnaireItem[]
      item?: QuestionnaireItem
    }
  } catch (err) {
    console.error('getQns failed:', err)
    return { ok: false }
  }
})

export function isRecent(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return now.getTime() - d.getTime() < 6 * 60 * 60 * 1000
}