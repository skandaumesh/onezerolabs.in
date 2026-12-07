import { notFound } from 'next/navigation'
import { DocPage } from '@/components/docs/DocPage'
import { getUser, requireUser } from '@/lib/auth'
import { getMyDoc } from '@/lib/docs'

export async function generateMetadata({ params }) {
  const { id } = await params
  const user = await getUser()
  const doc = user ? await getMyDoc(id, user.id) : null
  return { title: doc ? doc.title || 'Untitled doc' : 'Not found' }
}

/** A doc a founder is in. Being a founder opens no one else's doc. */
export default async function FounderDocPage({ params }) {
  const user = await requireUser()
  const { id } = await params
  const doc = await getMyDoc(id, user.id)
  if (!doc) notFound()
  return <DocPage user={user} doc={doc} back={{ href: '/docs', label: 'Docs' }} />
}
