import { ArticleContentDoc, ArticleItem } from './types'

function localeText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const obj = value as { body?: string; content?: string }
    return obj.body ?? obj.content ?? ''
  }
  return ''
}

export function parseArticleContent(item: ArticleItem): ArticleContentDoc {
  const raw = item.content
  if (raw && typeof raw === 'object' && 'locales' in raw) {
    const doc = raw as ArticleContentDoc
    const locales: Record<string, string> = {}
    for (const [key, value] of Object.entries(doc.locales)) {
      locales[key] = localeText(value)
    }
    return {
      default: doc.default || item.default_locale || 'en',
      locales,
    }
  }
  const def = item.default_locale ?? 'en'
  const body = typeof raw === 'string' ? raw : ''
  return { default: def, locales: { [def]: body } }
}

export function articleLocaleKeys(item: ArticleItem): string[] {
  if (item.available_locales?.length) return item.available_locales
  return Object.keys(parseArticleContent(item).locales).sort()
}

export function resolveArticleBody(item: ArticleItem, requested?: string): { locale: string; body?: string } {
  const doc = parseArticleContent(item)
  const keys = Object.keys(doc.locales).sort()
  const fallback =
    doc.default && keys.includes(doc.default) ? doc.default : keys[0] ?? 'en'
  const locale = requested && keys.includes(requested) ? requested : fallback
  const body = doc.locales[locale]
  return { locale, body: body || undefined }
}