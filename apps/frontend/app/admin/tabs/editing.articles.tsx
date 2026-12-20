'use client'

import { Montserrat } from "next/font/google"
import { useLayoutEffect, useRef, useState } from "react"
import { parseArticleContent } from "@/app/articles/content-doc"
import { ArticleAccessField, ArticleContentDoc, ArticleItem } from "@/app/articles/types"
import ArticleMarkdown from "@/lib/articleMarkdown/ArticleMarkdown"
import "./editing.articles.css"

const montserrat = Montserrat({
  weight: '400',
  subsets: ['latin'],
})

interface Score {
  name: string
  value: number
  max?: number
}

interface FormScore {
  name: string
  value: string
  max: string
}

function sanitizeNumber(value: string) {
  let v = value.replace(/[^0-9.]/g, '')
  const parts = v.split('.')
  if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('')
  return v
}

function localesForForm(item: Pick<ArticleItem, 'content' | 'default_locale'>): {
  defaultLocale: string
  locales: Record<string, string>
} {
  const doc = parseArticleContent(item as ArticleItem)
  return { defaultLocale: doc.default, locales: { ...doc.locales } }
}

function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={e => onChange(e.target.value)}
      className="article-content-editor font-mono text-sm"
      placeholder={placeholder}
      rows={1}
    />
  )
}

export default function ArticlesForm({ editId, initial, onSave, onCancel }: {
  editId: number | null
	initial: Pick<ArticleItem, 'title' | 'banner' | 'summary' | 'content' | 'default_locale' | 'tags' | 'access'> & {
    scores: Score[]
  }
	onSave: (data: {
    title: string
    scores: Score[]
    banner: string | null
    summary: string | null
    content: ArticleContentDoc
    tags?: string[]
    access: { id: string; hint: string; case_sensitive: boolean; secrets: string[] }[]
  }) => Promise<void>
  onCancel: () => void
}) {
  const seeded = localesForForm(initial)
  const [defaultLocale, setDefaultLocale] = useState(seeded.defaultLocale)
  const [activeLocale, setActiveLocale] = useState(seeded.defaultLocale)
  const [locales, setLocales] = useState<Record<string, string>>(seeded.locales)
  const [title, setTitle] = useState(initial.title)
  const [banner, setBanner] = useState(initial.banner ?? '')
  const [summary, setSummary] = useState(initial.summary ?? '')
  const [tags, setTags] = useState<string | undefined>(initial.tags?.join(" "))
  const [scores, setScores] = useState<FormScore[]>(
    initial.scores.map(s => ({ name: s.name, value: String(s.value ?? ''), max: String(s.max ?? '') }))
  )
  const [body, setBody] = useState(seeded.locales[seeded.defaultLocale] ?? '')
  const [contentPreview, setContentPreview] = useState(false)
  const [newLocaleCode, setNewLocaleCode] = useState('')
  const [access, setAccess] = useState<(ArticleAccessField & { secrets: string })[]>(
    (initial.access ?? []).map((f) => ({ ...f, secrets: '' })),
  )

  function switchLocale(next: string) {
    if (next === activeLocale) return
    const nextLocales = { ...locales, [activeLocale]: body }
    setLocales(nextLocales)
    setActiveLocale(next)
    setBody(nextLocales[next] ?? '')
  }

  function addLocale() {
    const code = newLocaleCode.trim().toLowerCase()
    if (!code || locales[code] !== undefined) return
    const nextLocales = { ...locales, [activeLocale]: body, [code]: '' }
    setLocales(nextLocales)
    setNewLocaleCode('')
    setActiveLocale(code)
    setBody('')
  }

  function removeLocale() {
    if (activeLocale === defaultLocale) return
    const nextLocales = { ...locales }
    delete nextLocales[activeLocale]
    setLocales(nextLocales)
    setActiveLocale(defaultLocale)
    setBody(nextLocales[defaultLocale] ?? '')
  }

  function addScore() {
    setScores([...scores, { name: '', value: '', max: '' }])
  }

  function updateScore(i: number, field: keyof FormScore, val: string) {
    const next = [...scores]
    next[i] = { ...next[i], [field]: val }
    setScores(next)
  }

  function updateScoreNumeric(i: number, field: 'value' | 'max', val: string) {
    updateScore(i, field, sanitizeNumber(val))
  }

  function removeScore(i: number) {
    setScores(scores.filter((_, idx) => idx !== i))
  }

  async function handleSave() {
    if (!title) return
    const savedLocales = { ...locales, [activeLocale]: body }
    const contentDoc: ArticleContentDoc = {
      default: defaultLocale,
      locales: savedLocales,
    }
    await onSave({
      title,
      scores: scores.filter((score) => score.name && score.value).map(s => ({
        name: s.name,
        value: s.value === '' ? 0 : Number(s.value),
        ...(s.max !== '' ? { max: Number(s.max) } : {}),
      })),
      banner: banner || null,
			summary: summary || null,
      tags: tags === undefined ? undefined : tags.split(" ").map(t => t.trim()).filter(Boolean),
      content: contentDoc,
      access: access.map((f) => ({
        id: f.id,
        hint: f.hint,
        case_sensitive: f.case_sensitive,
        secrets: f.secrets.split('\n').map((s) => s.trim()).filter(Boolean),
      })),
    })
  }

  return (
    <div className="article-editor-page">
      <p className="heading">{editId ? 'edit article' : 'new article'}</p>

      <div className="article-editor">
        <div className="content">
          <div className="content-toolbar">
            <span className="text-xs opacity-40">content (markdown)</span>
            <button onClick={() => setContentPreview(!contentPreview)}
              className="text-xs opacity-40 hover:opacity-100">
              {contentPreview ? 'edit' : 'preview'}
            </button>
          </div>
          {contentPreview ? (
            <div className={`article-content-preview ${montserrat.className}`}>
              <ArticleMarkdown source={body} />
            </div>
          ) : (
            <AutoGrowTextarea
              value={body}
              onChange={setBody}
              placeholder={"# heading\n**bold** *italic* ++underline++ ~~strike~~ `inline code`\n> quote\n- list item"}
            />
          )}
        </div>

        <div className="meta">
          <div className="locales">
            <span className="text-xs opacity-40">content locales (markdown only)</span>
            <div className="locale-row">
              {Object.keys(locales).sort().map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => switchLocale(code)}
                  className={`text-xs px-2 py-1 border ${activeLocale === code ? 'opacity-100 border-yellow-400 text-yellow-400' : 'opacity-40 border-current'}`}
                >
                  {code.toUpperCase()}
                  {defaultLocale === code ? ' *' : ''}
                </button>
              ))}
              <input
                value={newLocaleCode}
                onChange={e => setNewLocaleCode(e.target.value)}
                placeholder="ru"
                className="text-xs w-14 px-1"
              />
              <button type="button" onClick={addLocale} className="text-xs opacity-40 hover:opacity-100">+ locale</button>
              {activeLocale !== defaultLocale && (
                <>
                  <button type="button" onClick={() => setDefaultLocale(activeLocale)} className="text-xs opacity-40 hover:opacity-100">
                    set as default
                  </button>
                  <button type="button" onClick={removeLocale} className="text-xs opacity-40 hover:opacity-100">
                    remove locale
                  </button>
                </>
              )}
            </div>
          </div>

          {banner && (
            <img src={banner} className="banner" />
          )}

          <input value={title} onChange={e => setTitle(e.target.value)}
            className="title"
            placeholder="title" />

          <input placeholder="banner image URL" value={banner} title="banner image URL" onChange={e => setBanner(e.target.value)}
            className="field" />

          <input placeholder="summary" value={summary} title="summary" onChange={e => setSummary(e.target.value)}
            className="field muted" />

          <input placeholder="tags(divide by space)" value={tags} title="tags(divide by space)" onChange={e => setTags(e.target.value)}
            className="field muted" />

          <div className="access">
            <div className="access-head">
              <span className="text-xs opacity-40">access (private if any field has secrets)</span>
              <button type="button" onClick={() => setAccess([...access, { id: '', hint: 'password', case_sensitive: true, secrets: '' }])}
                className="text-xs opacity-40 hover:opacity-100">+ field</button>
            </div>
            {access.map((f, i) => (
              <div key={i} className="access-field">
                <input
                  placeholder="hint"
                  value={f.hint}
                  onChange={e => {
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
                    onChange={e => {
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
                  onChange={e => {
                    const next = [...access]
                    next[i] = { ...next[i], secrets: e.target.value }
                    setAccess(next)
                  }}
                  rows={3}
                />
                <button type="button" onClick={() => setAccess(access.filter((_, idx) => idx !== i))}
                  className="text-xs opacity-40 hover:opacity-100">remove</button>
              </div>
            ))}
          </div>

          <div className="scores">
            <div className="scores-head">
              <span className="text-xs opacity-40">scores</span>
              <button onClick={addScore}
                className="text-xs opacity-40 hover:opacity-100">+ add score</button>
            </div>
            {scores.map((s, i) => (
              <div key={i} className="score-row">
                <input placeholder="name" value={s.name} onChange={e => updateScore(i, 'name', e.target.value)}
                  className="px-0 py-1 text-sm flex-1 min-w-24" />
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={s.value}
                  onChange={e => updateScoreNumeric(i, 'value', e.target.value)}
                  className="px-0 py-1 text-sm w-12 text-center"
                />
                <span className="text-xs opacity-40">/</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="__"
                  value={s.max}
                  onChange={e => updateScoreNumeric(i, 'max', e.target.value)}
                  className="px-0 py-1 text-sm w-12 text-center"
                />
                <button onClick={() => removeScore(i)}
                  className="text-xs opacity-40 hover:opacity-100">x</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="article-editor-actions">
        <button onClick={handleSave}
          className="text-sm">{editId ? 'update' : 'create'}</button>
        <button onClick={onCancel}
          className="text-sm opacity-40 hover:opacity-100">cancel</button>
      </div>
    </div>
  )
}
