import Link from 'next/link'
import { redirect } from 'next/navigation'
import { QuestionnaireItem } from '../../types'
import '../results.css'

export const dynamic = 'force-dynamic'

export default async function ThanksPage({ params }: { params: Promise<{ id: string }> }) {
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
      <div className="qns-thanks">
        <h1>thanks!</h1>
        <p>your answers for &quot;{item.title}&quot; were saved.</p>
        <Link href={`/questionnaires/${id}`}>submit again</Link>
      </div>
    </div>
  )
}