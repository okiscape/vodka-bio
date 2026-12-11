import ArticlesList from './client.page'

export const dynamic = 'force-dynamic'

export default function Page() {
  return <ArticlesList apiBaseUrl={process.env.API_BASEURL ?? ''} />
}
