import { notFound } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { ActionForm, CheckButton, ConfirmSubmit, Submit } from '@/components/forms'
import { JoinMeet } from '@/components/MeetField'
import { SheetButton } from '@/components/Sheet'
import { TeamTaskForm } from '@/components/TeamTaskForm'
import { Badge, BUTTON_DANGER, BUTTON_SECONDARY, Card, Input, PageHeader, Textarea } from '@/components/ui'
import { addMyComment, addMySubtask, deleteMySubtask, deleteMyTask, toggleMySubtask, toggleMyTask } from '@/lib/actions/team'
import { requireMember } from '@/lib/auth'
import { PRIORITY_LABEL } from '@/lib/constants.mjs'
import { ago, dueLabel, todayIST } from '@/lib/dates.mjs'
import { isUuid } from '@/lib/forms'
import { getMemberTask, listComments, listMyProjectOptions, listSubtasks, listTeam } from '@/lib/queries'

export const metadata = { title: 'Task' }

export default async function TeamTaskPage({ params }) {
  const user = await requireMember()
  const { id } = await params
  const task = isUuid(id) ? await getMemberTask(id, user.id) : null
  if (!task) notFound()

  const today = todayIST()
  const mine = task.assignee_id === user.id || task.created_by === user.id
  const gaveIt = task.created_by === user.id
  const [subtasks, comments, team, projects] = await Promise.all([
    listSubtasks(task.id),
    listComments(task.id),
    gaveIt ? listTeam() : [],
    gaveIt ? listMyProjectOptions(user.id) : [],
  ])
  const due = task.due_date && !task.done_at ? dueLabel(task.due_date, today, task.due_time) : null

  return (
    <>
      <PageHeader
        back={{ href: '/team/tasks', label: 'Tasks' }}
        eyebrow={task.project_name ? `${task.company_name} · ${task.project_name}` : null}
        title={task.title}
        action={
          gaveIt && (
            <SheetButton label="Edit" title="Edit Task" className={`${BUTTON_SECONDARY} whitespace-nowrap`}>
              <TeamTaskForm team={team} projects={projects} meId={user.id} today={today} task={task} />
            </SheetButton>
          )
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <div className="flex items-center gap-3 px-4 py-3.5">
              {mine && <CheckButton action={toggleMyTask} id={task.id} done={task.done_at} label={task.title} blockedBy={task.is_blocked ? task.blocker_title : null} />}
              <div className="min-w-0">
                <div className="text-body font-medium text-ink md:text-sub">{task.done_at ? 'Done' : mine ? 'Not done yet' : 'Open'}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-foot text-muted">
                  {task.assignee_name && <span>For {task.assignee_id === user.id ? 'you' : task.assignee_name}</span>}
                  {task.created_by_name && <span>from {task.created_by === user.id ? 'you' : task.created_by_name}</span>}
                  {due && <Badge tone={due.tone}>{due.text}</Badge>}
                  {!task.done_at && task.priority !== 'medium' && <Badge tone={task.priority === 'low' ? 'plain' : 'soon'}>{PRIORITY_LABEL[task.priority]}</Badge>}
                </div>
              </div>
            </div>
            {task.meet_link && (
              <div className="px-4 pb-3.5">
                <JoinMeet link={task.meet_link} />
              </div>
            )}
            {task.notes && <p className="whitespace-pre-wrap break-words px-4 pb-4 text-body text-ink2 md:text-sub">{task.notes}</p>}
          </Card>

          <Card title="Steps" count={subtasks.length ? `${subtasks.filter((s) => s.done).length}/${subtasks.length}` : undefined}>
            {subtasks.length > 0 && (
              <ul className="rows rows-task">
                {subtasks.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 py-2.5 pl-4 pr-3">
                    {mine ? <CheckButton action={toggleMySubtask} id={s.id} done={s.done} label={s.title} square /> : null}
                    <span className={`min-w-0 flex-1 break-words text-body md:text-sub ${s.done ? 'text-muted line-through' : 'text-ink'}`}>{s.title}</span>
                    {mine && (
                      <ActionForm action={deleteMySubtask} errorTitle="Couldn’t Remove">
                        <input type="hidden" name="id" value={s.id} />
                        <ConfirmSubmit title="Remove Step?" message={`“${s.title}” comes off this task.`} confirm="Remove" aria-label={`Remove ${s.title}`} className="press flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-late">
                          <Trash2 size={16} aria-hidden="true" />
                        </ConfirmSubmit>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {mine ? (
              <ActionForm action={addMySubtask} reset className="flex flex-wrap gap-2 p-4 pt-2">
                <input type="hidden" name="task_id" value={task.id} />
                <div className="min-w-40 flex-1">
                  <Input name="title" required aria-label="New step" placeholder="Add a step" autoComplete="off" />
                </div>
                <Submit className={BUTTON_SECONDARY}>Add</Submit>
              </ActionForm>
            ) : (
              !subtasks.length && <p className="px-4 pb-4 text-foot text-muted">No steps.</p>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="Comments" count={comments.length || undefined}>
            {comments.length > 0 && (
              <ul className="rows">
                {comments.map((c) => (
                  <li key={c.id} className="px-4 py-3">
                    <div className="flex items-baseline justify-between gap-2 text-foot">
                      <span className="font-medium text-ink">{c.author_name ?? 'Someone'}</span>
                      <span className="text-muted">{ago(c.created_at)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sub text-ink2">{c.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <ActionForm action={addMyComment} reset className="space-y-2 p-4 pt-2">
              <input type="hidden" name="task_id" value={task.id} />
              <Textarea name="body" required aria-label="Comment" placeholder="Write an update or a question" />
              <Submit className={BUTTON_SECONDARY}>Comment</Submit>
            </ActionForm>
          </Card>

          {gaveIt && (
            <ActionForm action={deleteMyTask} errorTitle="Couldn’t Delete">
              <input type="hidden" name="id" value={task.id} />
              <ConfirmSubmit title="Delete Task?" message="It comes off everyone’s list, with its steps and comments." className={BUTTON_DANGER}>
                Delete task
              </ConfirmSubmit>
            </ActionForm>
          )}
        </div>
      </div>
    </>
  )
}
