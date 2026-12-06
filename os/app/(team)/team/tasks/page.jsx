import { SheetButton } from '@/components/Sheet'
import { TeamTaskForm } from '@/components/TeamTaskForm'
import { TeamTaskRow } from '@/components/TeamTaskRow'
import { BUTTON_PRIMARY, Card, Empty, PageHeader, Tabs } from '@/components/ui'
import { requireMember } from '@/lib/auth'
import { addDays, todayIST } from '@/lib/dates.mjs'
import { listMyProjectOptions, listMyTasks, listTeam } from '@/lib/queries'

export const metadata = { title: 'Tasks' }

const VIEWS = [
  { value: 'mine', label: 'For me' },
  { value: 'given', label: 'Given by me' },
  { value: 'done', label: 'Done' },
]

/** Open tasks grouped the way a day is planned: late, today, this week, later, no date. */
const groupsFor = (tasks, today) => {
  const week = addDays(today, 7)
  return [
    { title: 'Overdue', items: tasks.filter((t) => t.due_date && t.due_date < today) },
    { title: 'Today', items: tasks.filter((t) => t.due_date === today) },
    { title: 'Next 7 days', items: tasks.filter((t) => t.due_date > today && t.due_date <= week) },
    { title: 'Later', items: tasks.filter((t) => t.due_date > week) },
    { title: 'No date', items: tasks.filter((t) => !t.due_date) },
  ].filter((g) => g.items.length)
}

export default async function TeamTasksPage({ searchParams }) {
  const user = await requireMember()
  const today = todayIST()
  const params = await searchParams
  const view = VIEWS.some((v) => v.value === params.view) ? params.view : 'mine'
  const [tasks, team, projects] = await Promise.all([listMyTasks(user.id, view), listTeam(), listMyProjectOptions(user.id)])

  const addTask = (
    <SheetButton label="Add task" title="New Task" className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
      <TeamTaskForm team={team} projects={projects} meId={user.id} today={today} />
    </SheetButton>
  )
  const groups = view === 'done' ? [{ title: 'Recently finished', items: tasks }] : groupsFor(tasks, today)

  return (
    <>
      <PageHeader back={{ href: '/team', label: 'My Day' }} title="Tasks" action={addTask} />
      <div className="mb-4">
        <Tabs label="Which tasks" active={view} items={VIEWS.map((v) => ({ ...v, href: v.value === 'mine' ? '/team/tasks' : `/team/tasks?view=${v.value}` }))} />
      </div>

      {groups.length && tasks.length ? (
        <div className="space-y-4">
          {groups.map((g) => (
            <Card key={g.title} title={g.title} count={g.items.length}>
              <ul className="rows rows-task">
                {g.items.map((t) => (
                  <TeamTaskRow key={t.id} task={t} today={today} meId={user.id} />
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <Empty title={view === 'given' ? 'You haven’t given anyone a task' : view === 'done' ? 'Nothing finished yet' : 'No tasks for you'} action={view === 'done' ? null : addTask}>
            {view === 'given'
              ? 'Give a task to a teammate or a founder, and they’re told on their phone.'
              : 'Tasks given to you appear here, and your phone reminds you when each is due.'}
          </Empty>
        </Card>
      )}
    </>
  )
}
