import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import './article.css'
import { Montserrat } from 'next/font/google'
import { resolveArticleBody } from '../content-doc'
import { ArticleItem } from '../types'
import ArticleMarkdown from '@/lib/articleMarkdown/ArticleMarkdown'
import ArticleGate from './article-gate'
import ArticleMeta from './article-meta'

export const dynamic = 'force-dynamic'

const montserrat = Montserrat({
  weight: '400',
  subsets: ['latin'],
})

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const res = await fetch(`${process.env.API_BASEURL}/articles/${id}`)
  if (!res.ok) return {}
  const data = await res.json() as { item: ArticleItem }
  const item = data.item
  const pageTitle = process.env.NODE_ENV == "development" ? "[dev] okiscape" : "okiscape"

  if (item.private) {
    return {
      title: `${pageTitle}: ` + (item.title || 'private article'),
      openGraph: item.banner ? { images: [{ url: item.banner }] } : undefined,
    }
  }

  const title = item.title
  const description = item.summary || `article by okiscape`
  const imgUrl = item.banner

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
            preview={item}
          />
        ) : (
          <>
            {body && (
              <ArticleMarkdown source={body} className={`content ${montserrat.className}`} />
            )}
            <ArticleMeta
              item={item}
              locale={locale}
              className={montserrat.className}
              words={words}
              readMin={readMin}
            />
          </>
        )}
      </div>
    </div>
  )
}
