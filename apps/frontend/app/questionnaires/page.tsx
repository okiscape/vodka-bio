import QuestionnairesList from './client.page'

export const dynamic = 'force-dynamic'

export default function Page() {
  return <QuestionnairesList apiBaseUrl={process.env.API_BASEURL ?? ''} />
}
