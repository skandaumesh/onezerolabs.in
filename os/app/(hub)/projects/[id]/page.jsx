import Link from 'next/link'
import { notFound } from 'next/navigation'
import { X } from 'lucide-react'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/forms'
import { LinkedDocRow } from '@/components/LinkedDocRow'
import { LinkedUpload } from '@/components/LinkedUpload'
import { SheetButton } from '@/components/Sheet'
import { TaskQuickAdd } from '@/components/TaskQuickAdd'
import { TaskRow } from '@/components/TaskRow'
import { Avatar, Badge, BUTTON_DANGER, BUTTON_SECONDARY, BUTTON_TEXT, Card, Empty, PageHeader, Progress, Select } from '@/components/ui'
import { addProjectMember, deleteLinkedDocument, removeProjectMember, uploadToProject } from '@/lib/actions/people'
import { deleteProject } from '@/lib/actions/projects'
import { getUser, requireUser } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { PROJECT_STATUS_LABEL } from '@/lib/constants.mjs'
import { dueLabel, todayIST } from '@/lib/dates.mjs'
import { isUuid } from '@/lib/forms'
import { getProject, listProjectDocuments, listProjectMembers, listProjectTasks, listTeam } from '@/lib/queries'

export async function generateMetadata({ params }) {
  const { id } = await params
  const project = (await getUser()) && isUuid(id) ? await getProject(id) : null
  return { title: project?.name ?? 'Not found' }
}

function Fact({ label, children }) {
  return (
    <div>
      <div className="text-foot text-muted">{label}</div>
      <div className="mt-0.5 text-body text-ink md:text-sub">{children}</div>
    </div>
  )
}

export default async function ProjectPage({ params }) {
  const user = await requireUser()
  const { id } = await params
  const project = isUuid(id) ? await getProject(id) : null
  if (!project) notFound()

  const today = todayIST()
  const [tasks, users, members, docs] = await Promise.all([listProjectTasks(id), listTeam(), listProjectMembers(id), listProjectDocuments(id)])
  // Employees not on this project yet, who can be added.
  const addable = users.filter((u) => u.role === 'employee' && !members.some((m) => m.id === u.id))
  const due = project.due_date && project.status !== 'done' ? dueLabel(project.due_date, today) : null

  return (
    <>
      <PageHeader
        back={{ href: `/clients/${project.company_id}`, label: project.company_name }}
        title={project.name}
        action={
          <Link href={`/projects/${id}/edit`} className={BUTTON_SECONDARY}>
            Edit
          </Link>
        }
      />

      <Card className="mb-4 p-4 md:p-5">
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <Fact label="Status">
            <Badge tone={project.status === 'done' ? 'good' : 'plain'}>{PROJECT_STATUS_LABEL[project.status]}</Badge>
          </Fact>
          <Fact label="Owner">{project.owner_name ?? 'No owner'}</Fact>
          <Fact label="Deadline">
            {due ? <Badge tone={due.tone}>{due.text}</Badge> : project.due_date ? 'Finished' : 'Not set'}
          </Fact>
        </div>
        {project.description && (
          <p className="mt-4 whitespace-pre-line break-words text-body text-ink2 md:text-sub">{project.description}</p>
        )}
        <div className="mt-4">
          <Progress done={project.done_tasks} total={project.total_tasks} />
        </div>
      </Card>

      <Card
        title="Tasks"
        count={tasks.length}
        action={
          <SheetButton label="Add task" title="New task" className={BUTTON_TEXT}>
            <TaskQuickAdd users={users} projectId={id} defaultAssignee={project.owner_id ?? user.id} />
          </SheetButton>
        }
      >
        {tasks.length ? (
          <ul className="rows rows-task">
            {tasks.map((task) => (
              <TaskRow key={task.id} task={task} today={today} showProject={false} />
            ))}
          </ul>
        ) : (
          <Empty title="No tasks yet">Add the steps to finish this project, in order.</Empty>
        )}
      </Card>


      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card title="Team" count={members.length || undefined}>
          {members.length > 0 && (
            <ul className="rows">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2 pl-4 pr-2">
                  <Avatar name={m.name} photo={avatarUrl(m.id, m.avatar_v)} />
                  <span className="min-w-0 flex-1">
                    <Link href={`/people/${m.id}`} className="block truncate text-sub text-ink">
                      {m.name}
                    </Link>
                    <span className="block truncate text-foot text-muted">{m.active ? (m.job_title ?? 'Employee') : 'Switched off'}</span>
                  </span>
                  <ActionForm action={removeProjectMember} errorTitle="Couldn’t Remove">
                    <input type="hidden" name="project_id" value={id} />
                    <input type="hidden" name="user_id" value={m.id} />
                    <ConfirmSubmit
                      title={`Take ${m.name} Off?`}
                      message="They stop seeing this project and its documentation. Tasks already given to them stay theirs."
                      confirm="Take Off"
                      aria-label={`Take ${m.name} off this project`}
                      className="press flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-late"
                    >
                      <X size={17} aria-hidden="true" />
                    </ConfirmSubmit>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
          {users.some((u) => u.role === 'employee') ? (
            <ActionForm action={addProjectMember} success="Added to the project" className="flex flex-wrap gap-2 p-4 pt-2">
              <input type="hidden" name="project_id" value={id} />
              {addable.length ? (
                <>
                  <div className="min-w-40 flex-1">
                    <Select name="user_id" aria-label="Employee to add" options={addable.map((u) => ({ value: u.id, label: u.name }))} />
                  </div>
                  <Submit className={BUTTON_SECONDARY}>Add</Submit>
                </>
              ) : (
                <p className="text-foot text-muted">Everyone on the team is on this project.</p>
              )}
            </ActionForm>
          ) : (
            <p className="px-4 pb-4 text-foot text-muted">Add employees on the Team page first. People on a project see it, its tasks and its documentation in their workspace.</p>
          )}
        </Card>

        <Card
          title="Documentation"
          count={docs.length || undefined}
          action={
            <SheetButton label="Upload" title="Upload to This Project" className={BUTTON_TEXT}>
              <LinkedUpload action={uploadToProject} fields={{ project_id: id }} />
            </SheetButton>
          }
        >
          {docs.length ? (
            <ul className="rows">
              {docs.map((d) => (
                <LinkedDocRow key={d.id} doc={d} href={`/documents/file/${d.id}`} deleteAction={deleteLinkedDocument} />
              ))}
            </ul>
          ) : (
            <Empty title="No documentation yet">The brief, designs or handover notes. Everyone on the project sees them.</Empty>
          )}
        </Card>
      </div>

      <ActionForm action={deleteProject} errorTitle="Couldn’t Delete" className="mt-4">
        <input type="hidden" name="id" value={id} />
        <ConfirmSubmit title={`Delete ${project.name}?`} message="All its tasks go with it. This can’t be undone." className={BUTTON_DANGER}>
          Delete project
        </ConfirmSubmit>
      </ActionForm>
    </>
  )
}
