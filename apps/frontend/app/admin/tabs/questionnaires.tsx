'use client'

import { useEffect, useState } from 'react'
import { QnsDefinition, QuestionnaireItem, QuestionnaireKind } from '@/app/questionnaires/types'
import QuestionnairesForm from './editing.questionnaires'
import QuestionnairesAdminList from './list.questionnaires'
import QuestionnairesStats from './stats.questionnaires'

export default function QuestionnairesTab({
  apiBaseUrl,
  headers,
  showStatus,
}: {
  apiBaseUrl: string
  headers: () => Record<string, string>
  showStatus: (ok: boolean, text: string) => void
}) {
  const [items, setItems] = useState<QuestionnaireItem[]>([])
  const [editing, setEditing] = useState<{
    title: string
    summary: string
    banner: string | null
    tags?: string[]
    kind: QuestionnaireKind
    definition: QnsDefinition
    access?: QuestionnaireItem['access']
  } | null>(null)
  const [editId, setEditId] = useState<number | null>(null)
  const [statsItem, setStatsItem] = useState<QuestionnaireItem | null>(null)

  function load() {
    fetch(`${apiBaseUrl}/questionnaires?short`)
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => showStatus(false, 'failed to load questionnaires'))
  }

  useEffect(load, [])

  function newForm() {
    setEditing({
      title: '',
      summary: '',
      banner: null,
      kind: 'survey',
      definition: { questions: [], outcomes: [] },
    })
    setEditId(null)
    setStatsItem(null)
  }

  async function startEdit(item: QuestionnaireItem) {
    try {
      const r = await fetch(`${apiBaseUrl}/questionnaires/${item.id}`, { headers: headers() })
      if (!r.ok) throw new Error('load failed')
      const full = (await r.json()).item as QuestionnaireItem
      setEditing({
        title: full.title,
        summary: full.summary ?? '',
        banner: full.banner,
        tags: full.tags,
        kind: full.kind,
        definition: full.definition ?? { questions: [], outcomes: [] },
        access: full.access,
      })
      setEditId(full.id)
      setStatsItem(null)
    } catch (e: unknown) {
      showStatus(false, e instanceof Error ? e.message : 'failed to load')
    }
  }

  function cancelEdit() {
    setEditing(null)
    setEditId(null)
  }

  async function save(data: {
    title: string
    summary: string | null
    banner: string | null
    tags?: string[]
    kind: QuestionnaireKind
    definition: QnsDefinition
    access: { id: string; hint: string; case_sensitive: boolean; secrets: string[] }[]
  }) {
    const method = editId ? 'PATCH' : 'POST'
    const url = editId ? `${apiBaseUrl}/questionnaires/${editId}` : `${apiBaseUrl}/questionnaires`
    const r = await fetch(url, {
      method,
      headers: headers(),
      body: JSON.stringify(data),
    })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      throw new Error(d.message || 'save failed')
    }
    showStatus(true, editId ? 'updated' : 'created')
    cancelEdit()
    load()
  }

  async function remove(id: number) {
    if (!confirm(`delete questionnaire #${id}?`)) return
    try {
      const r = await fetch(`${apiBaseUrl}/questionnaires/${id}`, {
        method: 'DELETE',
        headers: { Authorization: headers().Authorization },
      })
      if (!r.ok) throw new Error('delete failed')
      load()
    } catch (e: unknown) {
      showStatus(false, e instanceof Error ? e.message : 'delete failed')
    }
  }

  if (statsItem) {
    return (
      <QuestionnairesStats
        apiBaseUrl={apiBaseUrl}
        headers={headers}
        item={statsItem}
        onBack={() => setStatsItem(null)}
      />
    )
  }

  if (editing) {
    return (
      <QuestionnairesForm
        editId={editId}
        initial={editing}
        onSave={save}
        onCancel={cancelEdit}
        onOpenStats={
          editId
            ? () => {
                const found = items.find((i) => i.id === editId)
                if (found) {
                  cancelEdit()
                  setStatsItem(found)
                }
              }
            : undefined
        }
      />
    )
  }

  return (
    <QuestionnairesAdminList
      items={items}
      onNew={newForm}
      onEdit={startEdit}
      onStats={setStatsItem}
      onRemove={remove}
    />
  )
}