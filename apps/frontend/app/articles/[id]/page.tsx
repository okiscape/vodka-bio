import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import './article.css'
import { Montserrat } from 'next/font/google'
import { isRecent } from '../funcs'
import { articleLocaleKeys, resolveArticleBody } from '../content-doc'
import { ArticleItem } from '../types'
import ArticleMarkdown from '@/lib/articleMarkdown/ArticleMarkdown'
import ArticleLocaleSelect from './article-locale-input'
import ArticleHeadingMap from './article-heading-map'
import ArticleGate from './article-gate'

export const dynamic = 'force-dynamic'

const montserrat = Montserrat({
  weight: '400',
  subsets: ['latin'],
})

function fmtDate(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const res = await fetch(`${process.env.API_BASEURL}/articles/${id}`)
  if (!res.ok) return {}
  const data = await res.json() as { item: ArticleItem }
  const item = data.item

  const title = item.title
  const description = item.summary || `article by okiscape`
  const imgUrl = item.banner

  const pageTitle = process.env.NODE_ENV == "development" ? "[dev] okiscape" : "okiscape"

  return {
    title: `${pageTitle}: ` + title,
		description,
    openGraph: {
      title: "okiscape: " + title,
      description,
      images: imgUrl ? [{ url: imgUrl }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: "okiscape: " + title,
			description,
      creator: "okiscape",
      images: imgUrl ? [imgUrl] : [],
    },
  }
}


export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ loc?: string }>
}) {
  const { id } = await params
  const { loc } = await searchParams
  const res = await fetch(`${process.env.API_BASEURL}/articles/${id}`)
  if (!res.ok) return redirect("/404")
  const data = await res.json() as { item: ArticleItem }
  const item = data.item
  const localeKeys = articleLocaleKeys(item)
  const { locale, body } = resolveArticleBody(item, loc)
  const words = body
    ? body.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean).length
    : 0
  const readMin = words > 0 ? Math.max(1, Math.ceil(words / 120)) : 0

  return (
    <div className="article-page">
      <Link href="/articles" className="back">
        &lt;- back to articles
      </Link>
      <div className="article">
        {item.private ? (
          <ArticleGate
            apiBaseUrl={process.env.API_BASEURL ?? ''}
            articleId={id}
            fields={item.access ?? []}
            loc={loc}
            className={montserrat.className}
          />
        ) : (
          body && (
            <ArticleMarkdown source={body} className={`content ${montserrat.className}`} />
          )
        )}
        <div className={"meta "+montserrat.className}>
          {!item.private && <ArticleLocaleSelect locales={localeKeys} active={locale} />}
          {item.banner && (
            <img
              src={item.banner}
              alt={item.title}
              className="banner"
            />
          )}
          <div className="title-row">
            <p className="title">{item.title}</p>
            {isRecent(item.updated_at) && (
              <p className="recent">recently updated</p>
            )}
          </div>
          <div className="dates">
            <p>created {fmtDate(item.created_at)}</p>
            {item.created_at != item.updated_at && <p>updated {fmtDate(item.updated_at)}</p>}
					</div>
					{item.tags && <p className={`tags ` + montserrat.className}>[{item.tags?.join("] [")}]</p>}
					{item.summary && <p className={`summary ` + montserrat.className}>{item.summary}</p>}
          {item.scores.length > 0 && (
            <div className="scores">
              {item.scores.map((s, i) => (
                <div className="score" key={i}>
                  <div className="score-name">{s.name}</div>
                  <div className="score-value">
                    {s.value}
                    {s.max &&
                      <span className="score-max">
                        <span className="sep">/</span>{s.max}
                      </span>}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!item.private && (
            <>
              <p className="dates">Words: {words}</p>
              <p className="dates">Estimated reading: ~{readMin} minutes (120wpm)</p>
              <ArticleHeadingMap contentKey={locale} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
