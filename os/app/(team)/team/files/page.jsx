import Link from 'next/link'
import { Upload } from 'lucide-react'
import { FileCard, teamFile } from '@/components/DocumentGrid'
import { LinkedUpload } from '@/components/LinkedUpload'
import { SheetButton } from '@/components/Sheet'
import { TeamDocsTabs } from '@/components/docs/DocsList'
import { BUTTON_PRIMARY, PageHeader } from '@/components/ui'
import { uploadMyDocument } from '@/lib/actions/team'
import { requireMember } from '@/lib/auth'
import { listMyProjects, listPersonDocuments, listProjectDocuments } from '@/lib/queries'

export const metadata = { title: 'Files' }

/**
 * Their own documents, and the documentation of each project they work on, as
 * files with their first page showing, as in Documents. A file opens in its own page.
 */
export default async function TeamFilesPage() {
  const user = await requireMember()
  const [mine, projects] = await Promise.all([listPersonDocuments(user.id), listMyProjects(user.id)])
  const projectDocs = await Promise.all(projects.map(async (p) => ({ project: p, docs: await listProjectDocuments(p.id) })))
  const places = [
    { value: 'mine', label: 'My documents' },
    ...projects.filter((p) => p.status !== 'done').map((p) => ({ value: p.id, label: `${p.company_name} · ${p.name}` })),
  ]

  const upload = (
    <SheetButton
      title="Upload Files"
      className={`${BUTTON_PRIMARY} whitespace-nowrap`}
      label={
        <>
          <Upload size={17} aria-hidden="true" />
          Upload
        </>
      }
    >
      <LinkedUpload action={uploadMyDocument} places={places} />
    </SheetButton>
  )

  return (
    <>
      <PageHeader back={{ href: '/team', label: 'My Day' }} title="Files" action={upload} />
      <TeamDocsTabs active="files" />
      <div className="space-y-4">
        <FileCard title="My documents" documents={mine} fileHref={teamFile} emptyTitle="Nothing here yet">
          Letters the founders give you, such as your offer or internship letter, appear here. You can keep your own notes here too.
        </FileCard>

        {projectDocs
          .filter(({ docs }) => docs.length)
          .map(({ project, docs }) => (
            <FileCard
              key={project.id}
              title={project.name}
              documents={docs}
              fileHref={teamFile}
              action={
                <Link href={`/team/projects/${project.id}`} className="press text-sub font-medium text-accent">
                  Project
                </Link>
              }
            />
          ))}
      </div>
    </>
  )
}
