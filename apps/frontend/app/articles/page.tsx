import { Metadata } from 'next'
import ArticlesList from './client.page'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
}): Promise<Metadata> {
  const description = "okiscape's articles"
  const title = "various articles written by okiscape"

  return {
    title: title,
    description,
    openGraph: {
      title: title,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title: title,
      description,
      creator: 'okiscape',
    },
  }
}

export default function Page() {
  return <ArticlesList apiBaseUrl={process.env.API_BASEURL ?? ''} />
}
