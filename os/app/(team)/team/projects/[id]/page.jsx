import { notFound } from 'next/navigation'
import { LinkedDocRow } from '@/components/LinkedDocRow'
import { LinkedUpload } from '@/components/LinkedUpload'
import { SheetButton } from '@/components/Sheet'
import { TeamTaskForm } from '@/components/TeamTaskForm'
import { TeamTaskRow } from '@/components/TeamTaskRow'
import { Avatar, Badge, BUTTON_PRIMARY, BUTTON_SECONDARY, Card, Empty, PageHeader } from '@/components/ui'
import { deleteMyDocument, uploadMyDocument } from '@/lib/actions/team'
import { requireMember } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { PROJECT_STATUS_LABEL } from '@/lib/constants.mjs'
import { dueLabel, todayIST } from '@/lib/dates.mjs'
import { isUuid } from '@/lib/forms'
import { getMemberProject, listMemberProjectTasks, listMyProjectOptions, listProjectDocuments, listProjectMembers, listTeam } from '@/lib/queries'

export const metadata = { title: 'Project' }

/** A project they work on: the brief, its tasks, who else is on it, and its documentation. */
export default async function TeamProjectPage({ params }) {
  const user = await requireMember()
  const { id } = await params
  const project = isUuid(id) ? await getMemberProject(id, user.id) : null
  if (!project) notFound()

  const today = todayIST()
  const [tasks, members, docs, team, projects] = await Promise.all([
    listMemberProjectTasks(project.id),
    listProjectMembers(project.id),
    listProjectDocuments(project.id),
    listTeam(),
    listMyProjectOptions(user.id),
  ])
  const open = tasks.filter((t) => !t.done_at)
  const finished = tasks.filter((t) => t.done_at)
  const due = project.due_date && project.status !== 'done' ? dueLabel(project.due_date, today) : null

  return (
    <>
      <PageHeader
        back={{ href: '/team/projects', label: 'Projects' }}
        eyebrow={project.company_name}
        title={project.name}
        action={
          project.status !== 'done' && (
            <SheetButton label="Add task" title="New Task" className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
              <TeamTaskForm team={team} projects={projects} meId={user.id} today={today} defaultProject={project.id} />
            </SheetButton>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sub text-ink2">
        <Badge>{PROJECT_STATUS_LABEL[project.status]}</Badge>
        {due && <Badge tone={due.tone}>{due.text}</Badge>}
        {project.owner_name && <span>Led by {project.owner_name}</span>}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {project.description && (
            <Card title="Brief">
              <p className="whitespace-pre-wrap break-words px-4 pb-4 text-body text-ink2 md:text-sub">{project.description}</p>
            </Card>
          )}

          <Card title="Tasks" count={`${finished.length}/${tasks.length}`}>
            {open.length ? (
              <ul className="rows rows-task">
                {open.map((t) => (
                  <TeamTaskRow key={t.id} task={t} today={today} meId={user.id} showProject={false} />
                ))}
              </ul>
            ) : (
              <Empty title={tasks.length ? 'Every task is done' : 'No tasks yet'}>Add one to plan the work, and give it to whoever is doing it.</Empty>
            )}
          </Card>

          {finished.length > 0 && (
            <Card title="Done" count={finished.length}>
              <ul className="rows rows-task">
                {finished.slice(0, 20).map((t) => (
                  <TeamTaskRow key={t.id} task={t} today={today} meId={user.id} showProject={false} />
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <Card
            title="Documentation"
            count={docs.length || undefined}
            action={
              <SheetButton label="Upload" title="Upload to This Project" className={`${BUTTON_SECONDARY} !min-h-9 whitespace-nowrap`}>
                <LinkedUpload action={uploadMyDocument} fields={{ where: project.id }} />
              </SheetButton>
            }
          >
            {docs.length ? (
              <ul className="rows">
                {docs.map((d) => (
                  <LinkedDocRow key={d.id} doc={d} href={`/team/docs/${d.id}`} deleteAction={d.uploaded_by === user.id ? deleteMyDocument : null} />
                ))}
              </ul>
            ) : (
              <Empty title="No documentation yet">Keep the brief, designs, logins guide or handover notes here, for everyone on the project.</Empty>
            )}
          </Card>

          <Card title="Team" count={members.length}>
            <ul className="rows">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
                  <Avatar name={m.name} photo={avatarUrl(m.id, m.avatar_v)} />
                  <span className="min-w-0">
                    <span className="block truncate text-sub text-ink">{m.id === user.id ? `${m.name} (you)` : m.name}</span>
                    {m.job_title && <span className="block truncate text-foot text-muted">{m.job_title}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}
