'use client'

import { useEffect, useState } from 'react'
import { QnsDefinition, QuestionnaireItem, QuestionnaireKind } from '@/app/questionnaires/types'
import QuestionnairesForm from './editing.questionnaires'
import QuestionnairesAdminList from './list.questionnaires'
import QuestionnairesStats from './stats.questionnaires'

type Draft = {
  title: string
  summary: string
  banner: string | null
  tags?: string[]
  kind: QuestionnaireKind
  definition: QnsDefinition
  access?: QuestionnaireItem['access']
}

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
  const [screen, setScreen] = useState<'list' | 'detail'>('list')
  const [detailTab, setDetailTab] = useState<'edit' | 'stats'>('edit')
  const [editId, setEditId] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)

  function load() {
    fetch(`${apiBaseUrl}/questionnaires?short`)
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => showStatus(false, 'failed to load questionnaires'))
  }

  useEffect(load, [])

  function backToList() {
    setScreen('list')
    setEditId(null)
    setDraft(null)
    setDetailTab('edit')
  }

  function newForm() {
    setDraft({
      title: '',
      summary: '',
      banner: null,
      kind: 'survey',
      definition: { questions: [], outcomes: [] },
    })
    setEditId(null)
    setDetailTab('edit')
    setScreen('detail')
  }

  async function openDetail(item: QuestionnaireItem, tab: 'edit' | 'stats') {
    try {
      const r = await fetch(`${apiBaseUrl}/questionnaires/${item.id}`, { headers: headers() })
      if (!r.ok) throw new Error('load failed')
      const full = (await r.json()).item as QuestionnaireItem
      setDraft({
        title: full.title,
        summary: full.summary ?? '',
        banner: full.banner,
        tags: full.tags,
        kind: full.kind,
        definition: full.definition ?? { questions: [], outcomes: [] },
        access: full.access,
      })
      setEditId(full.id)
      setDetailTab(tab)
      setScreen('detail')
    } catch (e: unknown) {
      showStatus(false, e instanceof Error ? e.message : 'failed to load')
    }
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
    backToList()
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

  if (screen === 'detail' && draft) {
    const canStats = editId != null
    return (
      <>
        <div hidden={detailTab !== 'edit'}>
          <QuestionnairesForm
            editId={editId}
            initial={draft}
            detailTab={detailTab}
            canStats={canStats}
            onDetailTabChange={setDetailTab}
            onSave={save}
            onCancel={backToList}
          />
        </div>
        {canStats && (
          <div hidden={detailTab !== 'stats'}>
            <QuestionnairesStats
              apiBaseUrl={apiBaseUrl}
              headers={headers}
              itemId={editId!}
              draft={draft}
              detailTab={detailTab}
              onDetailTabChange={setDetailTab}
              onCancel={backToList}
            />
          </div>
        )}
      </>
    )
  }

  return (
    <QuestionnairesAdminList
      items={items}
      onNew={newForm}
      onEdit={(item) => openDetail(item, 'edit')}
      onStats={(item) => openDetail(item, 'stats')}
      onRemove={remove}
    />
  )
}