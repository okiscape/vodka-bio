'use client'

import { useState } from 'react'
import {
  QnsDefinition,
  QnsOption,
  QnsOutcome,
  QnsQuestion,
  QnsStepLabel,
  QuestionFormat,
  QuestionnaireAccessField,
  QuestionnaireKind,
} from '@/app/questionnaires/types'
import './editing.articles.css'
import './editing.questionnaires.css'

function newId() {
  return Math.random().toString(36).slice(2, 10)
}

function emptyOutcome(): QnsOutcome {
  return { id: newId(), title: '', description: '', image: null }
}

function emptyQuestion(): QnsQuestion {
  return {
    id: newId(),
    prompt: '',
    format: 'radio',
    options: [{ id: newId(), label: '', weights: {} }],
  }
}

function ensureOutcomes(def: QnsDefinition): QnsOutcome[] {
  return def.outcomes?.length ? def.outcomes.map((o) => ({ ...o, image: o.image ?? null })) : []
}

function ensureQuestions(def: QnsDefinition): QnsQuestion[] {
  return (def.questions ?? []).map((q) => ({
    ...q,
    options: q.options?.map((o) => ({ ...o, weights: { ...o.weights } })),
    stepLabels: q.stepLabels?.map((s) => ({ ...s, weights: { ...s.weights } })),
  }))
}

export default function QuestionnairesForm({
  editId,
  initial,
  onSave,
  onCancel,
  onOpenStats,
}: {
  editId: number | null
  initial: {
    title: string
    summary: string
    banner: string | null
    tags?: string[]
    kind: QuestionnaireKind
    definition: QnsDefinition
    access?: QuestionnaireAccessField[]
  }
  onSave: (data: {
    title: string
    summary: string | null
    banner: string | null
    tags?: string[]
    kind: QuestionnaireKind
    definition: QnsDefinition
    access: { id: string; hint: string; case_sensitive: boolean; secrets: string[] }[]
  }) => Promise<void>
  onCancel: () => void
  onOpenStats?: () => void
}) {
  const [title, setTitle] = useState(initial.title)
  const [summary, setSummary] = useState(initial.summary)
  const [banner, setBanner] = useState(initial.banner ?? '')
  const [tags, setTags] = useState(initial.tags?.join(' ') ?? '')
  const [kind, setKind] = useState<QuestionnaireKind>(initial.kind)
  const [outcomes, setOutcomes] = useState<QnsOutcome[]>(() =>
    ensureOutcomes(initial.definition ?? { questions: [] }),
  )
  const [questions, setQuestions] = useState<QnsQuestion[]>(() =>
    ensureQuestions(initial.definition ?? { questions: [] }),
  )
  const [access, setAccess] = useState<(QuestionnaireAccessField & { secrets: string })[]>(
    (initial.access ?? []).map((f) => ({ ...f, secrets: '' })),
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const isTest = kind === 'test'

  function addOutcome() {
    setOutcomes([...outcomes, emptyOutcome()])
  }

  function updateOutcome(i: number, patch: Partial<QnsOutcome>) {
    const next = [...outcomes]
    next[i] = { ...next[i], ...patch }
    setOutcomes(next)
  }

  function removeOutcome(i: number) {
    setOutcomes(outcomes.filter((_, idx) => idx !== i))
  }

  function addQuestion() {
    setQuestions([...questions, emptyQuestion()])
  }

  function updateQuestion(i: number, patch: Partial<QnsQuestion>) {
    const next = [...questions]
    next[i] = { ...next[i], ...patch }
    setQuestions(next)
  }

  function removeQuestion(i: number) {
    setQuestions(questions.filter((_, idx) => idx !== i))
  }

  function setQuestionFormat(i: number, format: QuestionFormat) {
    const q = questions[i]
    const patch: Partial<QnsQuestion> = { format }
    if (format === 'radio' || format === 'checkbox') {
      patch.options = q.options?.length
        ? q.options
        : [{ id: newId(), label: '', weights: {} }]
    }
    if (format === 'slider') {
      patch.min = q.min ?? 0
      patch.max = q.max ?? 5
      patch.leftLabel = q.leftLabel ?? ''
      patch.rightLabel = q.rightLabel ?? ''
      patch.stepLabels = q.stepLabels?.length
        ? q.stepLabels
        : [{ from: 0, to: 5, label: '', weights: {} }]
    }
    if (format === 'text') {
      patch.placeholder = q.placeholder ?? ''
    }
    updateQuestion(i, patch)
  }

  function addOption(qi: number) {
    const q = questions[qi]
    const opts = [...(q.options ?? []), { id: newId(), label: '', weights: {} }]
    updateQuestion(qi, { options: opts })
  }

  function updateOption(qi: number, oi: number, patch: Partial<QnsOption>) {
    const q = questions[qi]
    const opts = [...(q.options ?? [])]
    opts[oi] = { ...opts[oi], ...patch }
    updateQuestion(qi, { options: opts })
  }

  function setOptionWeight(qi: number, oi: number, outcomeId: string, raw: string) {
    const n = parseInt(raw, 10)
    const val = Number.isFinite(n) ? n : 0
    const w = { ...(questions[qi].options?.[oi].weights ?? {}), [outcomeId]: val }
    updateOption(qi, oi, { weights: w })
  }

  function removeOption(qi: number, oi: number) {
    const q = questions[qi]
    updateQuestion(qi, { options: (q.options ?? []).filter((_, idx) => idx !== oi) })
  }

  function addStepLabel(qi: number) {
    const q = questions[qi]
    const steps = [...(q.stepLabels ?? []), { from: 0, to: 0, label: '', weights: {} }]
    updateQuestion(qi, { stepLabels: steps })
  }

  function updateStep(qi: number, si: number, patch: Partial<QnsStepLabel>) {
    const q = questions[qi]
    const steps = [...(q.stepLabels ?? [])]
    steps[si] = { ...steps[si], ...patch }
    updateQuestion(qi, { stepLabels: steps })
  }

  function setStepWeight(qi: number, si: number, outcomeId: string, raw: string) {
    const n = parseInt(raw, 10)
    const val = Number.isFinite(n) ? n : 0
    const w = { ...(questions[qi].stepLabels?.[si].weights ?? {}), [outcomeId]: val }
    updateStep(qi, si, { weights: w })
  }

  function removeStep(qi: number, si: number) {
    const q = questions[qi]
    updateQuestion(qi, { stepLabels: (q.stepLabels ?? []).filter((_, idx) => idx !== si) })
  }

  async function handleSave() {
    if (!title.trim()) return
    setErr('')
    const definition: QnsDefinition = {
      questions: questions.map((q) => {
        const copy = { ...q }
        if (copy.format === 'text') {
          delete copy.options
          delete copy.stepLabels
        }
        if (copy.format === 'slider') delete copy.options
        if (copy.format === 'radio' || copy.format === 'checkbox') delete copy.stepLabels
        return copy
      }),
      outcomes: isTest ? outcomes : [],
    }

    setBusy(true)
    try {
      await onSave({
        title: title.trim(),
        summary: summary.trim() || null,
        banner: banner.trim() || null,
        tags: tags.trim() ? tags.split(/\s+/).filter(Boolean) : undefined,
        kind,
        definition,
        access: access.map((f) => ({
          id: f.id,
          hint: f.hint,
          case_sensitive: f.case_sensitive,
          secrets: f.secrets.split('\n').map((s) => s.trim()).filter(Boolean),
        })),
      })
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'save failed')
    } finally {
      setBusy(false)
    }
  }

  const formats: QuestionFormat[] = ['radio', 'slider', 'text', 'checkbox']

  return (
    <div className="article-editor-page qns-editor-page">
      <p className="heading">{editId ? `edit ${kind}` : 'new questionnaire'}</p>

      <div className="article-editor">
        <div className="content">
          {isTest && (
            <section className="qns-editor-block">
              <div className="qns-editor-block-head">
                <span className="label">outcomes (test results)</span>
                <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={addOutcome}>
                  + add outcome
                </button>
              </div>
              {outcomes.map((o, i) => (
                <div key={o.id} className="qns-outcome-card">
                  <div className="card-head">
                    <span className="card-title">outcome {i + 1}</span>
                    <button
                      type="button"
                      className="text-xs opacity-40 hover:opacity-100"
                      onClick={() => removeOutcome(i)}
                    >
                      delete
                    </button>
                  </div>
                  {o.image && <img src={o.image} alt="" className="w-full max-h-32 object-cover opacity-80" />}
                  <input
                    placeholder="result title"
                    value={o.title}
                    onChange={(e) => updateOutcome(i, { title: e.target.value })}
                  />
                  <input
                    placeholder="badge image url"
                    value={o.image ?? ''}
                    onChange={(e) => updateOutcome(i, { image: e.target.value || null })}
                  />
                  <textarea
                    placeholder="result description"
                    value={o.description}
                    onChange={(e) => updateOutcome(i, { description: e.target.value })}
                  />
                </div>
              ))}
            </section>
          )}

          <section className="qns-editor-block">
            <div className="qns-editor-block-head">
              <span className="label">
                {isTest ? 'questions (all types + outcome weights)' : 'questions (survey mode — no outcomes)'}
              </span>
              <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={addQuestion}>
                + add question
              </button>
            </div>

            {questions.map((q, qi) => (
              <div key={q.id} className="qns-question-card">
                <div className="card-head">
                  <span className="card-title">q{qi + 1} · format:</span>
                  <button
                    type="button"
                    className="text-xs opacity-40 hover:opacity-100"
                    onClick={() => removeQuestion(qi)}
                  >
                    delete
                  </button>
                </div>
                <div className="qns-format-row">
                  {formats.map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={q.format === f ? 'active' : ''}
                      onClick={() => setQuestionFormat(qi, f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <input
                  placeholder="question prompt"
                  value={q.prompt}
                  onChange={(e) => updateQuestion(qi, { prompt: e.target.value })}
                />

                {(q.format === 'radio' || q.format === 'checkbox') && (
                  <div className="qns-options-block">
                    <span className="subhead">options:</span>
                    {(q.options ?? []).map((opt, oi) => (
                      <div key={opt.id} className="qns-option-row">
                        <input
                          type="text"
                          placeholder="option label"
                          value={opt.label}
                          onChange={(e) => updateOption(qi, oi, { label: e.target.value })}
                        />
                        {isTest &&
                          outcomes.map((o) => (
                            <span key={o.id} className="weight">
                              <span title={o.title}>{o.title || o.id.slice(0, 4)}</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={opt.weights?.[o.id] ?? 0}
                                onChange={(e) => setOptionWeight(qi, oi, o.id, e.target.value)}
                              />
                            </span>
                          ))}
                        <button
                          type="button"
                          className="text-xs opacity-40"
                          onClick={() => removeOption(qi, oi)}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={() => addOption(qi)}>
                      + option
                    </button>
                  </div>
                )}

                {q.format === 'slider' && (
                  <div className="qns-slider-block">
                    <div className="qns-option-row">
                      <span className="opacity-50 text-xs">min</span>
                      <input
                        type="number"
                        value={q.min ?? 0}
                        onChange={(e) => updateQuestion(qi, { min: Number(e.target.value) })}
                      />
                      <span className="opacity-50 text-xs">max</span>
                      <input
                        type="number"
                        value={q.max ?? 5}
                        onChange={(e) => updateQuestion(qi, { max: Number(e.target.value) })}
                      />
                    </div>
                    <input
                      placeholder="left label"
                      value={q.leftLabel ?? ''}
                      onChange={(e) => updateQuestion(qi, { leftLabel: e.target.value })}
                    />
                    <input
                      placeholder="right label"
                      value={q.rightLabel ?? ''}
                      onChange={(e) => updateQuestion(qi, { rightLabel: e.target.value })}
                    />
                    <span className="subhead">step labels:</span>
                    {(q.stepLabels ?? []).map((step, si) => (
                      <div key={si} className="qns-step-row">
                        <input
                          type="number"
                          value={step.from}
                          onChange={(e) => updateStep(qi, si, { from: Number(e.target.value) })}
                        />
                        <span>–</span>
                        <input
                          type="number"
                          value={step.to}
                          onChange={(e) => updateStep(qi, si, { to: Number(e.target.value) })}
                        />
                        <input
                          className="label-input"
                          placeholder="label"
                          value={step.label}
                          onChange={(e) => updateStep(qi, si, { label: e.target.value })}
                        />
                        {isTest &&
                          outcomes.map((o) => (
                            <span key={o.id} className="weight">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={step.weights?.[o.id] ?? 0}
                                onChange={(e) => setStepWeight(qi, si, o.id, e.target.value)}
                              />
                            </span>
                          ))}
                        <button type="button" className="text-xs opacity-40" onClick={() => removeStep(qi, si)}>
                          ×
                        </button>
                      </div>
                    ))}
                    <button type="button" className="text-xs opacity-40 hover:opacity-100" onClick={() => addStepLabel(qi)}>
                      + step range
                    </button>
                  </div>
                )}

                {q.format === 'text' && (
                  <>
                    <input
                      placeholder="placeholder"
                      value={q.placeholder ?? ''}
                      onChange={(e) => updateQuestion(qi, { placeholder: e.target.value })}
                    />
                    {isTest && (
                      <p className="qns-hint-line">
                        freeform text input does not affect outcome weights
                      </p>
                    )}
                  </>
                )}
              </div>
            ))}
          </section>
        </div>

        <div className="meta">
          <div className="kind-row">
            <span>questionnaire type</span>
            <button type="button" className={kind === 'test' ? 'active' : ''} onClick={() => setKind('test')}>
              test
            </button>
            <button type="button" className={kind === 'survey' ? 'active' : ''} onClick={() => setKind('survey')}>
              survey
            </button>
          </div>

          {banner && <img src={banner} className="banner" alt="" />}

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="title"
            placeholder="title"
          />

          <input
            placeholder="banner image URL"
            value={banner}
            onChange={(e) => setBanner(e.target.value)}
            className="field"
          />

          <input
            placeholder="summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="field muted"
          />

          <input
            placeholder="tags (divide by space)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            className="field muted"
          />

          <div className="access">
            <div className="access-head">
              <span className="text-xs opacity-40">access (private if any field has secrets)</span>
              <button
                type="button"
                onClick={() =>
                  setAccess([...access, { id: '', hint: 'password', case_sensitive: true, secrets: '' }])
                }
                className="text-xs opacity-40 hover:opacity-100"
              >
                + field
              </button>
            </div>
            {access.length === 0 && <p className="access-note">access (public)</p>}
            {access.map((f, i) => (
              <div key={i} className="access-field">
                <input
                  placeholder="hint"
                  value={f.hint}
                  onChange={(e) => {
                    const next = [...access]
                    next[i] = { ...next[i], hint: e.target.value }
                    setAccess(next)
                  }}
                  className="field"
                />
                <label className="case">
                  <input
                    type="checkbox"
                    checked={f.case_sensitive}
                    onChange={(e) => {
                      const next = [...access]
                      next[i] = { ...next[i], case_sensitive: e.target.checked }
                      setAccess(next)
                    }}
                  />
                  case sensitive
                </label>
                <textarea
                  placeholder={f.id ? 'new secrets, one per line (empty = keep)' : 'secrets, one per line'}
                  value={f.secrets}
                  onChange={(e) => {
                    const next = [...access]
                    next[i] = { ...next[i], secrets: e.target.value }
                    setAccess(next)
                  }}
                  rows={3}
                />
                <button
                  type="button"
                  onClick={() => setAccess(access.filter((_, idx) => idx !== i))}
                  className="text-xs opacity-40 hover:opacity-100"
                >
                  remove
                </button>
              </div>
            ))}
          </div>

          {editId && onOpenStats && (
            <div className="meta-links">
              <span className="opacity-100">edit</span>
              <button type="button" onClick={onOpenStats}>
                statistics
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="article-editor-actions">
        {err && <p className="text-xs opacity-50">{err}</p>}
        <button type="button" className="text-sm" disabled={busy} onClick={handleSave}>
          save changes
        </button>
        <button type="button" className="text-sm opacity-40 hover:opacity-100" onClick={onCancel}>
          cancel
        </button>
      </div>
    </div>
  )
}