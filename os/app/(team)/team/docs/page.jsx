import { DocsList } from '@/components/docs/DocsList'
import { requireMember } from '@/lib/auth'

export const metadata = { title: 'Docs' }

export default async function TeamDocsPage() {
  const user = await requireMember()
  return <DocsList user={user} back={{ href: '/team', label: 'My Day' }} team />
}
