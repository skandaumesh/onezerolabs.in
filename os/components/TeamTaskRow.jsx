import Link from 'next/link'
import { ListTree, Repeat } from 'lucide-react'
import { CheckButton } from '@/components/forms'
import { JoinMeet } from '@/components/MeetField'
import { Badge } from '@/components/ui'
import { toggleMyTask } from '@/lib/actions/team'
import { PRIORITY_LABEL, RECURRENCE_LABEL } from '@/lib/constants.mjs'
import { dueLabel, formatDay } from '@/lib/dates.mjs'

const PRIORITY_TONE = { critical: 'late', high: 'soon' }

/**
 * A task in the team workspace. Says who it came from, or who it is for when
 * this person gave it. Only a task given to them or by them can be ticked here.
 */
export function TeamTaskRow({ task, today, meId, showProject = true }) {
  const done = Boolean(task.done_at)
  const due = task.due_date ? dueLabel(task.due_date, today, task.due_time) : null
  const canTick = task.assignee_id === meId || task.created_by === meId
  const who =
    task.assignee_id === meId
      ? task.created_by && task.created_by !== meId
        ? `From ${task.created_by_name}`
        : null
      : task.assignee_name
        ? `For ${task.assignee_name}`
        : null

  return (
    <li className="row-press flex flex-wrap items-start gap-x-3 px-4 py-3">
      {canTick ? (
        <CheckButton action={toggleMyTask} id={task.id} done={task.done_at} label={task.title} blockedBy={task.is_blocked ? task.blocker_title : null} />
      ) : (
        <span aria-hidden="true" className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center">
          <span className="tick opacity-40" data-done={done} />
        </span>
      )}
      <div className="min-w-0 flex-1 basis-40">
        <Link
          href={`/team/tasks/${task.id}`}
          className={`break-words text-body after:absolute after:inset-0 md:text-sub ${done ? 'text-muted line-through' : 'text-ink'}`}
        >
          {task.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-foot text-muted">
          {showProject && task.project_name && (
            <span className="break-words">
              {task.company_name} · {task.project_name}
            </span>
          )}
          {who && <span>{who}</span>}
          {!done && task.priority in PRIORITY_TONE && <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>}
          {!done && due && <Badge tone={due.tone}>{due.text}</Badge>}
          {!done && <JoinMeet link={task.meet_link} compact />}
          {done && task.due_date && <span>Due {formatDay(task.due_date, today)}</span>}
          {task.subtask_count > 0 && (
            <span className="inline-flex items-center gap-1">
              <ListTree size={13} aria-hidden="true" />
              {task.subtask_done}/{task.subtask_count}
            </span>
          )}
          {task.recurrence !== 'none' && (
            <span className="inline-flex items-center gap-1">
              <Repeat size={13} aria-hidden="true" />
              {RECURRENCE_LABEL[task.recurrence]}
            </span>
          )}
        </div>
      </div>
    </li>
  )
}
