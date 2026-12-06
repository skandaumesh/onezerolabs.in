import Link from 'next/link'
import { LinkedDocRow } from '@/components/LinkedDocRow'
import { LinkedUpload } from '@/components/LinkedUpload'
import { SheetButton } from '@/components/Sheet'
import { BUTTON_PRIMARY, Card, Empty, PageHeader } from '@/components/ui'
import { deleteMyDocument, uploadMyDocument } from '@/lib/actions/team'
import { requireMember } from '@/lib/auth'
import { listMyProjects, listPersonDocuments, listProjectDocuments } from '@/lib/queries'

export const metadata = { title: 'Docs' }

/** Their own documents, and the documentation of each project they work on. */
export default async function TeamDocsPage() {
  const user = await requireMember()
  const [mine, projects] = await Promise.all([listPersonDocuments(user.id), listMyProjects(user.id)])
  const projectDocs = await Promise.all(projects.map(async (p) => ({ project: p, docs: await listProjectDocuments(p.id) })))
  const places = [
    { value: 'mine', label: 'My documents' },
    ...projects.filter((p) => p.status !== 'done').map((p) => ({ value: p.id, label: `${p.company_name} · ${p.name}` })),
  ]

  const upload = (
    <SheetButton label="Upload" title="Upload Files" className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
      <LinkedUpload action={uploadMyDocument} places={places} />
    </SheetButton>
  )

  return (
    <>
      <PageHeader back={{ href: '/team', label: 'My Day' }} title="Docs" action={upload} />
      <div className="space-y-4">
        <Card title="My documents" count={mine.length || undefined}>
          {mine.length ? (
            <ul className="rows">
              {mine.map((d) => (
                <LinkedDocRow key={d.id} doc={d} href={`/team/docs/${d.id}`} deleteAction={d.uploaded_by === user.id ? deleteMyDocument : null} />
              ))}
            </ul>
          ) : (
            <Empty title="Nothing here yet">Letters the founders give you, such as your offer or internship letter, appear here. You can keep your own notes here too.</Empty>
          )}
        </Card>

        {projectDocs
          .filter(({ docs }) => docs.length)
          .map(({ project, docs }) => (
            <Card
              key={project.id}
              title={project.name}
              count={docs.length}
              action={
                <Link href={`/team/projects/${project.id}`} className="press text-sub font-medium text-accent">
                  Project
                </Link>
              }
            >
              <ul className="rows">
                {docs.map((d) => (
                  <LinkedDocRow key={d.id} doc={d} href={`/team/docs/${d.id}`} deleteAction={d.uploaded_by === user.id ? deleteMyDocument : null} />
                ))}
              </ul>
            </Card>
          ))}
      </div>
    </>
  )
}
