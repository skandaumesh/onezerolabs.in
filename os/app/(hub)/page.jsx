import Link from 'next/link'
import { CalendarDays, Clapperboard, Files, Images, IndianRupee, Landmark, NotebookPen, ReceiptText, Target, UsersRound } from 'lucide-react'
import { TaskRow } from '@/components/TaskRow'
import { Badge, Card, Empty, PageHeader } from '@/components/ui'
import { requireUser } from '@/lib/auth'
import { STAGE_LABEL } from '@/lib/constants.mjs'
import { dueLabel, formatDay, hourIST, todayIST } from '@/lib/dates.mjs'
import { getOverview } from '@/lib/queries'

export const metadata = { title: 'Overview' }

const greeting = () => {
  const hour = hourIST()
  if (hour < 12) return 'Good morning'
  return hour < 17 ? 'Good afternoon' : 'Good evening'
}

function Stat({ label, value, href, alert }) {
  return (
    <Link href={href} className="press card-surface block rounded-card bg-surface p-4 md:p-5">
      <div className={`text-[2.125rem] font-bold leading-none tracking-[-0.03em] tabular-nums ${alert && value > 0 ? 'text-late' : 'text-ink'}`}>
        {value}
      </div>
      <div className="mt-2 text-foot text-muted">{label}</div>
    </Link>
  )
}

// Every part of the OS, as a button with its name and nothing else: what is
// inside each shows once it is opened. Colours as on an iPhone: Calendar red,
// Notes yellow, money in green, blue and indigo.
const FEATURES = [
  { href: '/schedules', title: 'Schedules', icon: CalendarDays, color: '#FF3B30' },
  { href: '/goals', title: 'Goals', icon: Target, color: '#FF9500' },
  { href: '/content', title: 'Content', icon: Clapperboard, color: '#AF52DE' },
  { href: '/events', title: 'Events', icon: Images, color: '#FF2D55' },
  { href: '/revenue', title: 'Revenue', icon: IndianRupee, color: '#34C759' },
  { href: '/invoices', title: 'Invoices', icon: ReceiptText, color: '#007AFF' },
  { href: '/bank', title: 'Bank', icon: Landmark, color: '#5856D6' },
  { href: '/docs', title: 'Docs', icon: NotebookPen, color: '#E5A500' },
  { href: '/documents', title: 'Documents', icon: Files, color: '#30B0C7' },
  { href: '/people', title: 'Team', icon: UsersRound, color: '#8E8E93' },
]

/** The features as app icons, as on a phone's home screen: five to a row on a phone, all ten in one on a computer. */
function FeatureButtons() {
  return (
    <nav aria-label="Features" className="mb-5 grid grid-cols-5 gap-x-1 gap-y-4 lg:grid-cols-10">
      {FEATURES.map(({ href, title, icon: Icon, color }) => (
        <Link key={href} href={href} className="press flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-1">
          <span aria-hidden="true" className="flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-[0.95rem] text-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]" style={{ background: color }}>
            <Icon size={26} strokeWidth={1.9} />
          </span>
          <span className="w-full truncate text-center text-cap font-medium text-ink">{title}</span>
        </Link>
      ))}
    </nav>
  )
}

/** A list row whose whole width is the link, with a date on the right. */
function DateRow({ href, title, detail, due }) {
  return (
    <li className="row-press flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
      <div className="min-w-0">
        <Link href={href} className="break-words text-body text-ink after:absolute after:inset-0 md:text-sub">
          {title}
        </Link>
        {detail && <div className="mt-0.5 text-foot text-muted">{detail}</div>}
      </div>
      <Badge tone={due.tone}>{due.text}</Badge>
    </li>
  )
}

export default async function OverviewPage() {
  const user = await requireUser()
  const today = todayIST()
  const o = await getOverview(user.id, today)

  return (
    <>
      <PageHeader eyebrow={formatDay(today, today)} title={`${greeting()}, ${user.name}`} />

      <FeatureButtons />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active projects" value={o.active_projects} href="/projects" />
        <Stat label="Deadlines in the next 7 days" value={o.upcoming_deadlines} href="#deadlines" />
        <Stat label="Overdue tasks" value={o.overdue_tasks} href="#today" alert />
        <Stat label="Follow-ups due" value={o.follow_ups_due} href="#follow-ups" alert />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card id="today" title="Today’s priorities" count={o.attention.length}>
          {o.attention.length ? (
            <ul className="rows rows-task">
              {o.attention.map((task) => (
                <TaskRow key={task.id} task={task} today={today} />
              ))}
            </ul>
          ) : (
            <Empty title="Nothing due today">No overdue tasks either.</Empty>
          )}
        </Card>

        <Card id="follow-ups" title="Follow-ups due" count={o.followUps.length}>
          {o.followUps.length ? (
            <ul className="rows">
              {o.followUps.map((c) => (
                <DateRow
                  key={c.id}
                  href={`/clients/${c.id}`}
                  title={c.name}
                  detail={[STAGE_LABEL[c.stage], c.contact_name, c.owner_name].filter(Boolean).join(' · ')}
                  due={dueLabel(c.next_follow_up, today)}
                />
              ))}
            </ul>
          ) : (
            <Empty title="No follow-ups due">Nothing to chase today.</Empty>
          )}
        </Card>

        <Card id="deadlines" title="Coming up in the next 7 days" count={o.deadlines.length}>
          {o.deadlines.length ? (
            <ul className="rows">
              {o.deadlines.map((d) => (
                <DateRow
                  key={`${d.type}-${d.id}`}
                  href={d.type === 'task' ? `/tasks/${d.id}` : `/projects/${d.id}`}
                  title={d.title}
                  detail={[d.type === 'project' ? 'Project deadline' : null, d.company_name, d.person].filter(Boolean).join(' · ')}
                  due={dueLabel(d.due_date, today, d.due_time)}
                />
              ))}
            </ul>
          ) : (
            <Empty title="No deadlines this week" />
          )}
        </Card>

        <Card title="Waiting on clients" count={o.approvals.length}>
          {o.approvals.length ? (
            <ul className="rows rows-task">
              {o.approvals.map((task) => (
                <TaskRow key={task.id} task={task} today={today} />
              ))}
            </ul>
          ) : (
            <Empty title="No approvals outstanding">Set a task to “Awaiting client” and it will show here.</Empty>
          )}
        </Card>
      </div>
    </>
  )
}
