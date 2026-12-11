'use client'

import { useEffect, useState } from "react"
import ArticlesList from "./list.articles"
import ArticlesForm from "./editing.articles"

interface Score {
  name: string
  value: number
  max?: number
}

interface ArticleItem {
  id: number
  title: string
  scores: Score[]
  banner: string | null
  summary: string | null
  description?: string
  created_at: string
	updated_at: string
  tags?: string[]
}

export default function ArticlesTab({ apiBaseUrl, headers, showStatus }: {
  apiBaseUrl: string
  headers: () => Record<string, string>
  showStatus: (ok: boolean, text: string) => void
}) {
  const [items, setItems] = useState<ArticleItem[]>([])
  const [editing, setEditing] = useState<Partial<ArticleItem> & { scores: Score[] } | null>(null)
  const [editId, setEditId] = useState<number | null>(null)

  function load() {
    fetch(`${apiBaseUrl}/articles`)
      .then(r => r.json())
      .then(d => setItems(d.items))
      .catch(() => showStatus(false, 'failed to load articles'))
  }

  useEffect(load, [])

  function newForm() {
    setEditing({ title: '', scores: [], banner: null, summary: '', description: '' })
    setEditId(null)
  }

  function startEdit(item: ArticleItem) {
    setEditing({
      title: item.title,
      scores: item.scores.map(s => ({ name: s.name ?? '', value: s.value ?? 0, max: s.max ?? 10 })),
      banner: item.banner,
			summary: item.summary || '',
			tags: item.tags,
      description: item.description || '',
    })
    setEditId(item.id)
  }

  function cancelEdit() {
    setEditing(null)
    setEditId(null)
  }

  async function save(data: { title: string; scores: Score[]; banner: string | null; summary: string | null; description: string | null }) {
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
      const r = await fetch(`${apiBaseUrl}/article/${id}`, {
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
          description: editing.description ?? '',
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
