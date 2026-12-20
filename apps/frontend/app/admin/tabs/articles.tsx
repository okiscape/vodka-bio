'use client'

import { useEffect, useState } from "react"
import ArticlesList from "./list.articles"
import ArticlesForm from "./editing.articles"
import { ArticleContentDoc, ArticleItem, Score } from "@/app/articles/types"

export default function ArticlesTab({ apiBaseUrl, headers, showStatus }: {
  apiBaseUrl: string
  headers: () => Record<string, string>
  showStatus: (ok: boolean, text: string) => void
}) {
  const [items, setItems] = useState<ArticleItem[]>([])
  const [editing, setEditing] = useState<Partial<ArticleItem> & { scores: Score[] } | null>(null)
  const [editId, setEditId] = useState<number | null>(null)

  function load() {
    fetch(`${apiBaseUrl}/articles?short`)
      .then(r => r.json())
      .then(d => setItems(d.items))
      .catch(() => showStatus(false, 'failed to load articles'))
  }

  useEffect(load, [])

  function newForm() {
    setEditing({
      title: '',
      scores: [],
      banner: null,
      summary: '',
      content: { default: 'en', locales: { en: '' } },
    })
    setEditId(null)
  }

  async function startEdit(item: ArticleItem) {
    try {
      const r = await fetch(`${apiBaseUrl}/articles/${item.id}`, { headers: headers() })
      if (!r.ok) throw new Error('load failed')
      const full = (await r.json()).item as ArticleItem
      setEditing({
        title: full.title,
        scores: full.scores.map(s => ({ name: s.name ?? '', value: s.value ?? 0, max: s.max ?? 10 })),
        banner: full.banner,
        summary: full.summary || '',
        tags: full.tags,
        content: full.content,
        default_locale: full.default_locale,
        access: full.access,
      })
      setEditId(full.id)
    } catch (e: any) {
      showStatus(false, e.message || 'failed to load article')
    }
  }

  function cancelEdit() {
    setEditing(null)
    setEditId(null)
  }

  async function save(data: {
    title: string
    scores: Score[]
    banner: string | null
    summary: string | null
    content: ArticleContentDoc
    tags?: string[]
    access: { id: string; hint: string; case_sensitive: boolean; secrets: string[] }[]
  }) {
    try {
      const method = editId ? 'PATCH' : 'POST'
      const url = editId ? `${apiBaseUrl}/articles/${editId}` : `${apiBaseUrl}/articles`
      const r = await fetch(url, {
        method,
        headers: headers(),
        body: JSON.stringify(data),
      })
      if (!r.ok) { const d = await r.json(); throw new Error(d.message) }
      showStatus(true, editId ? 'updated' : 'created')
      cancelEdit()
      load()
    } catch (e: any) {
      showStatus(false, e.message || 'save failed')
    }
  }

  async function remove(id: number) {
    if (!confirm(`delete article #${id}?`)) return
    try {
      const r = await fetch(`${apiBaseUrl}/articles/${id}`, {
        method: 'DELETE',
        headers: {"Authorization": headers()["Authorization"]},
      })
      if (!r.ok) throw new Error('delete failed')
      load()
    } catch (e: any) {
      showStatus(false, e.message)
    }
  }

  if (editing) {
    return (
      <ArticlesForm
        editId={editId}
        initial={{
          title: editing.title!,
          scores: editing.scores,
          banner: editing.banner ?? null,
          summary: editing.summary ?? '',
          tags: editing.tags,
          content: editing.content ?? { default: 'en', locales: { en: '' } },
          default_locale: editing.default_locale,
          access: editing.access,
        }}
        onSave={save}
        onCancel={cancelEdit}
      />
    )
  }

  return (
    <ArticlesList
      items={items}
      onNew={newForm}
      onEdit={startEdit}
      onRemove={remove}
    />
  )
}