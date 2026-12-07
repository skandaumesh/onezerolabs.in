import { notFound, redirect } from 'next/navigation'
import { DocPage } from '@/components/docs/DocPage'
import { getUser, requireMember } from '@/lib/auth'
import { getMyDoc } from '@/lib/docs'
import { isUuid } from '@/lib/forms'
import { getMemberDocument } from '@/lib/queries'

export async function generateMetadata({ params }) {
  const { id } = await params
  const user = await getUser()
  const doc = user ? await getMyDoc(id, user.id) : null
  return { title: doc ? doc.title || 'Untitled doc' : 'Not found' }
}

export default async function TeamDocPage({ params }) {
  const user = await requireMember()
  const { id } = await params
  const doc = await getMyDoc(id, user.id)
  if (!doc) {
    // Files used to open at /team/docs/<id>. An old link to one goes to Files.
    if (isUuid(id) && (await getMemberDocument(id, user.id))) redirect(`/team/files/${id}`)
    notFound()
  }
  return <DocPage user={user} doc={doc} back={{ href: '/team/docs', label: 'Docs' }} />
}
