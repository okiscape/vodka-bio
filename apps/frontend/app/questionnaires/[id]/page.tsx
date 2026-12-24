import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import './qns.css'
import './results.css'
import { QuestionnaireItem } from '../types'
import QnsGate from './qns-gate'
import QnsTake from './qns-take'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const res = await fetch(`${process.env.API_BASEURL}/questionnaires/${id}`)
  if (!res.ok) return {}
  const data = (await res.json()) as { item: QuestionnaireItem }
  const item = data.item
  const pageTitle = process.env.NODE_ENV == 'development' ? '[dev] okiscape' : 'okiscape'

  if (item.private) {
    return {
      title: `${pageTitle}: ` + (item.title || 'private questionnaire'),
      openGraph: item.banner ? { images: [{ url: item.banner }] } : undefined,
    }
  }

  const title = item.title
  const description = item.summary || 'survey or test by okiscape'
  const imgUrl = item.banner

  return {
    title: `${pageTitle}: ` + title,
    description,
    openGraph: {
      title: 'okiscape: ' + title,
      description,
      images: imgUrl ? [{ url: imgUrl }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'okiscape: ' + title,
      description,
      creator: 'okiscape',
      images: imgUrl ? [imgUrl] : [],
    },
  }
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const res = await fetch(`${process.env.API_BASEURL}/questionnaires/${id}`)
  if (!res.ok) return redirect('/404')
  const data = (await res.json()) as { item: QuestionnaireItem }
  const item = data.item

  return (
    <div className="qns-item-page">
      <Link href="/questionnaires" className="back">
        &lt;- back to surveys &amp; tests
      </Link>
      <div className="qns-item">
        {item.private ? (
          <QnsGate
            apiBaseUrl={process.env.API_BASEURL ?? ''}
            qnsId={id}
            fields={item.access ?? []}
            preview={item}
          />
        ) : (
          <QnsTake apiBaseUrl={process.env.API_BASEURL ?? ''} item={item} />
        )}
      </div>
    </div>
  )
}