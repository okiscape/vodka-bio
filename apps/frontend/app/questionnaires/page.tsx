import { Metadata } from 'next'
import QuestionnairesList from './client.page'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
}): Promise<Metadata> {
  const description = "okiscape's surveys & tests!"

  return {
    title: 'okiscape: questionnaires',
    description,
    openGraph: {
      title: 'okiscape: questionnaires',
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title: 'okiscape: questionnaires',
      description,
      creator: 'okiscape',
    },
  }
}

export default function Page() {
  return <QuestionnairesList apiBaseUrl={process.env.API_BASEURL ?? ''} />
}
