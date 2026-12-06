import Link from 'next/link'
import { BellRing, ChevronRight } from 'lucide-react'
import { GoalRow } from '@/components/GoalRow'
import { TeamGoalRemove } from '@/components/TeamGoalForm'
import { SheetButton } from '@/components/Sheet'
import { TeamTaskForm } from '@/components/TeamTaskForm'
import { TeamTaskRow } from '@/components/TeamTaskRow'
import { Badge, BUTTON_PRIMARY, Card, Empty, PageHeader } from '@/components/ui'
import { stepMyGoal } from '@/lib/actions/team'
import { requireMember } from '@/lib/auth'
import { PROJECT_STATUS_LABEL } from '@/lib/constants.mjs'
import { addDays, dueLabel, formatDay, hourIST, todayIST } from '@/lib/dates.mjs'
import { periodStart } from '@/lib/goals.mjs'
import { listMyGoals, listMyProjectOptions, listMyProjects, listMyTasks, listTeam } from '@/lib/queries'

export const metadata = { title: 'My Day' }

const greeting = () => {
  const hour = hourIST()
  if (hour < 12) return 'Good morning'
  return hour < 17 ? 'Good afternoon' : 'Good evening'
}

/** An employee's day: what is due, what is coming, their goals and their projects. */
export default async function MyDayPage() {
  const user = await requireMember()
  const today = todayIST()
  const week = periodStart('week', today)
  const [tasks, dayGoals, weekGoals, projects, team, projectOptions] = await Promise.all([
    listMyTasks(user.id, 'mine'),
    listMyGoals(user.id, 'day', today),
    listMyGoals(user.id, 'week', week),
    listMyProjects(user.id),
    listTeam(),
    listMyProjectOptions(user.id),
  ])

  const now = tasks.filter((t) => t.due_date && t.due_date <= today)
  const soon = tasks.filter((t) => t.due_date && t.due_date > today && t.due_date <= addDays(today, 7))
  const someday = tasks.filter((t) => !t.due_date)
  const goalRow = (goal, period, start, phrase) => (
    <GoalRow
      key={goal.id}
      goal={goal}
      period={period}
      start={start}
      periodPhrase={phrase}
      stepAction={stepMyGoal}
      sheet={goal.created_by === user.id ? <TeamGoalRemove goal={goal} start={start} periodPhrase={phrase} /> : null}
    />
  )

  const addTask = (
    <SheetButton label="Add task" title="New Task" className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
      <TeamTaskForm team={team} projects={projectOptions} meId={user.id} today={today} />
    </SheetButton>
  )

  return (
    <>
      <PageHeader eyebrow={formatDay(today, today)} title={`${greeting()}, ${user.name.split(' ')[0]}`} action={addTask} />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Card title="Today" count={now.length}>
            {now.length ? (
              <ul className="rows rows-task">
                {now.map((t) => (
                  <TeamTaskRow key={t.id} task={t} today={today} meId={user.id} />
                ))}
              </ul>
            ) : (
              <Empty title="Nothing due today">Tasks given to you show here on the day they’re due, with a reminder on your phone.</Empty>
            )}
            <p className="flex items-center gap-1.5 px-4 pb-3.5 text-foot text-muted">
              <BellRing size={13} aria-hidden="true" />
              Your phone reminds you when each task is due, or at 9 am.
            </p>
          </Card>

          {soon.length > 0 && (
            <Card title="Next 7 days" count={soon.length}>
              <ul className="rows rows-task">
                {soon.map((t) => (
                  <TeamTaskRow key={t.id} task={t} today={today} meId={user.id} />
                ))}
              </ul>
            </Card>
          )}

          {someday.length > 0 && (
            <Card title="No date yet" count={someday.length}>
              <ul className="rows rows-task">
                {someday.map((t) => (
                  <TeamTaskRow key={t.id} task={t} today={today} meId={user.id} />
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="Goals today" count={dayGoals.length} action={<Link href="/team/goals" className="press text-sub font-medium text-accent">All goals</Link>}>
            {dayGoals.length ? (
              <ul className="rows pb-1">{dayGoals.map((g) => goalRow(g, 'day', today, 'today'))}</ul>
            ) : (
              <Empty title="No goals for today">Set your own on the Goals page, or a founder may set some for you.</Empty>
            )}
          </Card>

          {weekGoals.length > 0 && (
            <Card title="This week" count={weekGoals.length}>
              <ul className="rows pb-1">{weekGoals.map((g) => goalRow(g, 'week', week, 'this week'))}</ul>
            </Card>
          )}

          <Card title="My projects" count={projects.length}>
            {projects.length ? (
              <ul className="rows">
                {projects.map((p) => {
                  const due = p.due_date && p.status !== 'done' ? dueLabel(p.due_date, today) : null
                  return (
                    <li key={p.id} className="row-press flex items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <Link href={`/team/projects/${p.id}`} className="block break-words text-body text-ink after:absolute after:inset-0 md:text-sub">
                          {p.name}
                        </Link>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-foot text-muted">
                          <span>{p.company_name}</span>
                          <span>{PROJECT_STATUS_LABEL[p.status]}</span>
                          {due && <Badge tone={due.tone}>{due.text}</Badge>}
                        </span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Empty title="No projects yet">When a founder adds you to a project, it shows here with its tasks and documents.</Empty>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
