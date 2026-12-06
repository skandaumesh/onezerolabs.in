import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/forms'
import { GoalForm } from '@/components/GoalForm'
import { GoalRow } from '@/components/GoalRow'
import { NewLinkForm } from '@/components/InviteLink'
import { LinkedDocRow } from '@/components/LinkedDocRow'
import { LinkedUpload } from '@/components/LinkedUpload'
import { SheetButton } from '@/components/Sheet'
import { TaskQuickAdd } from '@/components/TaskQuickAdd'
import { TaskRow } from '@/components/TaskRow'
import { Avatar, Badge, BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY, Card, Empty, Field, Input, PageHeader } from '@/components/ui'
import { deleteLinkedDocument, setMemberActive, updateMember, uploadForMember } from '@/lib/actions/people'
import { requireUser } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { PROJECT_STATUS_LABEL } from '@/lib/constants.mjs'
import { todayIST } from '@/lib/dates.mjs'
import { isUuid } from '@/lib/forms'
import { periodStart } from '@/lib/goals.mjs'
import { getMember, listMyGoals, listMyProjects, listMyTasks, listPersonDocuments, listProjectOptions, listTeam } from '@/lib/queries'

export const metadata = { title: 'Employee' }

/** One employee as the founders see them: their work, their documents, and running their account. */
export default async function MemberPage({ params }) {
  await requireUser()
  const { id } = await params
  const member = isUuid(id) ? await getMember(id) : null
  if (!member || member.role !== 'employee') notFound()

  const today = todayIST()
  const week = periodStart('week', today)
  const [tasks, dayGoals, weekGoals, projects, docs, team, projectOptions] = await Promise.all([
    listMyTasks(member.id, 'mine'),
    listMyGoals(member.id, 'day', today),
    listMyGoals(member.id, 'week', week),
    listMyProjects(member.id),
    listPersonDocuments(member.id),
    listTeam(),
    listProjectOptions(),
  ])
  const first = member.name.split(' ')[0]

  return (
    <>
      <PageHeader
        back={{ href: '/people', label: 'Team' }}
        eyebrow={member.job_title ?? 'Employee'}
        title={member.name}
        action={
          member.active && (
            <SheetButton label="Give a task" title={`Task for ${first}`} className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
              <TaskQuickAdd users={team} projects={projectOptions} defaultAssignee={member.id} />
            </SheetButton>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Avatar name={member.name} photo={avatarUrl(member.id, member.avatar_v)} size="medium" />
        <span className="break-all text-sub text-ink2">{member.email}</span>
        {!member.active ? <Badge tone="late">Switched off</Badge> : !member.joined && <Badge tone="soon">Invite not opened</Badge>}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Card title="Open tasks" count={tasks.length}>
            {tasks.length ? (
              <ul className="rows rows-task">
                {tasks.map((t) => (
                  <TaskRow key={t.id} task={t} today={today} />
                ))}
              </ul>
            ) : (
              <Empty title={`Nothing open for ${first}`}>Tasks you give {first} show here, and on their phone with a reminder.</Empty>
            )}
          </Card>

          <Card
            title="Goals"
            count={dayGoals.length + weekGoals.length || undefined}
            action={
              member.active && (
                <SheetButton label="Set a goal" title={`Goal for ${first}`} className={`${BUTTON_SECONDARY} !min-h-9 whitespace-nowrap`}>
                  <GoalForm users={team} meId={member.id} period="week" on={week} />
                </SheetButton>
              )
            }
          >
            {dayGoals.length + weekGoals.length ? (
              <ul className="rows pb-1">
                {dayGoals.map((g) => (
                  <GoalRow key={g.id} goal={g} period="day" start={today} users={team} periodPhrase="today" />
                ))}
                {weekGoals.map((g) => (
                  <GoalRow key={g.id} goal={g} period="week" start={week} users={team} periodPhrase="this week" />
                ))}
              </ul>
            ) : (
              <Empty title="No goals today or this week">Set a daily, weekly, monthly or yearly goal for {first}. They tick it off in their workspace.</Empty>
            )}
          </Card>

          <Card title="Projects" count={projects.length}>
            {projects.length ? (
              <ul className="rows">
                {projects.map((p) => (
                  <li key={p.id} className="row-press flex items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <Link href={`/projects/${p.id}`} className="block break-words text-body text-ink after:absolute after:inset-0 md:text-sub">
                        {p.name}
                      </Link>
                      <span className="mt-0.5 block text-foot text-muted">
                        {p.company_name} · {PROJECT_STATUS_LABEL[p.status]}
                      </span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Not on any project">Add {first} to a project from the project’s page, under Team.</Empty>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card
            title="Documents"
            count={docs.length || undefined}
            action={
              <SheetButton label="Upload" title={`Documents for ${first}`} className={`${BUTTON_SECONDARY} !min-h-9 whitespace-nowrap`}>
                <LinkedUpload action={uploadForMember} fields={{ person_id: member.id }} />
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
              <Empty title="No documents yet">Their offer or internship letter and certificates. Only {first} and the founders see these.</Empty>
            )}
          </Card>

          <Card title="Account">
            <div className="space-y-2.5 p-4 pt-1">
              <SheetButton label="Edit name and role" title={`Edit ${first}`} className={`${BUTTON_SECONDARY} w-full`}>
                <ActionForm action={updateMember} closeOnSuccess success="Saved" className="grid gap-4 px-4 pb-4 pt-1">
                  <input type="hidden" name="id" value={member.id} />
                  <Field label="Name">
                    <Input name="name" required defaultValue={member.name} autoComplete="off" />
                  </Field>
                  <Field label="Role">
                    <Input name="job_title" defaultValue={member.job_title ?? ''} autoComplete="off" placeholder="Developer" />
                  </Field>
                  <Submit className={`${BUTTON_PRIMARY} w-full`}>Save</Submit>
                </ActionForm>
              </SheetButton>
              {member.active && (
                <SheetButton label={member.joined ? 'New sign-in link' : 'Invite link again'} title="Sign-in Link" className={`${BUTTON_SECONDARY} w-full`}>
                  <NewLinkForm id={member.id} name={member.name} />
                </SheetButton>
              )}
              <ActionForm action={setMemberActive} errorTitle="Couldn’t Change">
                <input type="hidden" name="id" value={member.id} />
                <input type="hidden" name="active" value={member.active ? 'no' : 'yes'} />
                {member.active ? (
                  <ConfirmSubmit
                    title={`Switch Off ${first}?`}
                    message={`${first} is signed out everywhere at once and can’t sign in. Their tasks and documents stay, so you can hand them on.`}
                    confirm="Switch Off"
                    className={`${BUTTON_DANGER} w-full`}
                  >
                    Switch off
                  </ConfirmSubmit>
                ) : (
                  <Submit className={`${BUTTON_SECONDARY} w-full`}>Switch back on</Submit>
                )}
              </ActionForm>
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
