import Link from 'next/link'
import { redirect } from 'next/navigation'
import RadarDiagram from '@/app/components/radar/RadarDiagram'
import { QnsOutcome, QuestionnaireItem } from '../../../types'
import QnsMetaSidebar from '../../qns-meta-sidebar'
import CopyResultLink from './copy-link'
import { Metadata } from 'next'

export const dynamic = 'force-dynamic'

type ResultPayload = {
  item: QuestionnaireItem
  outcome: QnsOutcome | null
  outcome_scores: Record<string, number>
  submission: { nickname?: string | null }
}


export async function generateMetadata({
  params,
}: {
    params: Promise<{
      id: string, token: string
    }>
}): Promise<Metadata> {
  const { id, token } = await params
  const res = await fetch(
    `${process.env.API_BASEURL}/questionnaires/${id}/results/${token}`,
    { next: {revalidate: 3600*12} },
  )
  if (!res.ok) return redirect('/404')

  const data = (await res.json()) as ResultPayload
  const { item, submission } = data
  if (!res.ok) return {}

  if (item.private) {
    return {
      title: `okiscape: ` + (item.title || 'private questionnaire'),
      openGraph: item.banner ? { images: [{ url: item.banner }] } : undefined,
    }
  }

  const title = `${submission.nickname || "anon"}'s' ${item.kind} result: ` + item.title
  const description = item.summary || 'survey or test by okiscape'
  const imgUrl = item.banner

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: imgUrl ? [{ url: imgUrl }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      creator: 'okiscape',
      images: imgUrl ? [imgUrl] : [],
    },
  }
}

export default async function ResultsPage({
  params,
}: {
  params: Promise<{ id: string; token: string }>
}) {
  const { id, token } = await params
  const res = await fetch(
    `${process.env.API_BASEURL}/questionnaires/${id}/results/${token}`,
    { cache: 'no-store' },
  )
  if (!res.ok) return redirect('/404')
  const data = (await res.json()) as ResultPayload
  const { item, outcome, outcome_scores } = data
  const def = item.definition
  const axes =
    def?.outcomes?.map((o) => o.id) ??
    Object.keys(outcome_scores).slice(0, 8)
  const axisLabels = Object.fromEntries(
    (def?.outcomes ?? []).map((o) => [o.id, o.title]),
  )
  const qCount = item.question_count ?? def?.questions.length ?? 0

  return (
    <div className="qns-item-page qns-results-page">
      <Link href="/questionnaires" className="back">
        &lt;- back to surveys &amp; tests
      </Link>
      <div className="qns-results-layout">
        <div className="qns-results-main">
          <p className="results-kicker">your result:</p>
          <h1 className="results-title">{outcome?.title ?? 'result'}</h1>
          {outcome?.image && (
            <img src={outcome.image} alt="" className="results-badge" />
          )}
          {outcome?.description && (
            <p className="results-desc">{outcome.description}</p>
          )}
          <div className="results-actions">
            <Link href={`/questionnaires/${id}`}>retake test</Link>
            <CopyResultLink qnsId={id} token={token} />
          </div>
          {axes.length >= 2 && (
            <section className="results-radar-section">
              <h2>result variants radar</h2>
              <RadarDiagram
                axes={axes}
                axisLabels={axisLabels}
                series={[
                  {
                    label: 'your profile',
                    kind: 'you',
                    values: outcome_scores,
                  },
                ]}
              />
            </section>
          )}
        </div>
        <QnsMetaSidebar
          item={item}
          completed={`${qCount} / ${qCount}`}
          hideEst
        />
      </div>
    </div>
  )
}
