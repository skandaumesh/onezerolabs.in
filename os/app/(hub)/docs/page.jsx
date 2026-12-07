import { DocsList } from '@/components/docs/DocsList'
import { requireUser } from '@/lib/auth'

export const metadata = { title: 'Docs' }

export default async function DocsPage() {
  const user = await requireUser()
  return <DocsList user={user} back={{ href: '/', label: 'Overview' }} />
}
