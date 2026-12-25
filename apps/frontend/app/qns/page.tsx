import { Metadata } from 'next'
import { redirect } from 'next/navigation'

export default function RatingsIndexPage() {
  redirect('/questionnaires')
}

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
