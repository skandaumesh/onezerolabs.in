import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Badge, Card, Empty, PageHeader, Progress } from '@/components/ui'
import { requireMember } from '@/lib/auth'
import { PROJECT_STATUS_LABEL } from '@/lib/constants.mjs'
import { dueLabel, todayIST } from '@/lib/dates.mjs'
import { listMyProjects } from '@/lib/queries'

export const metadata = { title: 'Projects' }

/** The projects a founder has added them to. Nothing about money is shown here. */
export default async function TeamProjectsPage() {
  const user = await requireMember()
  const today = todayIST()
  const projects = await listMyProjects(user.id)
  const open = projects.filter((p) => p.status !== 'done')
  const done = projects.filter((p) => p.status === 'done')

  const list = (items) => (
    <ul className="rows">
      {items.map((p) => {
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
              {p.total_tasks > 0 && (
                <span className="mt-2 block max-w-56">
                  <Progress done={p.done_tasks} total={p.total_tasks} />
                </span>
              )}
            </span>
            <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
          </li>
        )
      })}
    </ul>
  )

  return (
    <>
      <PageHeader back={{ href: '/team', label: 'My Day' }} title="Projects" />
      {projects.length ? (
        <div className="space-y-4">
          {open.length > 0 && <Card title="Working on" count={open.length}>{list(open)}</Card>}
          {done.length > 0 && <Card title="Finished" count={done.length}>{list(done)}</Card>}
        </div>
      ) : (
        <Card>
          <Empty title="No projects yet">When a founder adds you to a project, it shows here with its tasks and documentation.</Empty>
        </Card>
      )}
    </>
  )
}
