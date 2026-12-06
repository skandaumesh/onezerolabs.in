import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { AddMemberForm } from '@/components/InviteLink'
import { SheetButton } from '@/components/Sheet'
import { Avatar, Badge, BUTTON_PRIMARY, Card, Empty, PageHeader } from '@/components/ui'
import { requireUser } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { todayIST } from '@/lib/dates.mjs'
import { listMembers } from '@/lib/queries'

export const metadata = { title: 'Team' }

/**
 * The founders run the team from here: who is on it, how their work stands, and
 * adding someone. Employees work in their own workspace at /team.
 */
export default async function PeoplePage() {
  await requireUser()
  const members = await listMembers(todayIST())
  const founders = members.filter((m) => m.role === 'founder')
  const employees = members.filter((m) => m.role === 'employee' && m.active)
  const off = members.filter((m) => m.role === 'employee' && !m.active)

  const add = (
    <SheetButton label="Add employee" title="Add an Employee" className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
      <AddMemberForm />
    </SheetButton>
  )

  const row = (m) => (
    <li key={m.id} className="row-press flex items-center gap-3 px-4 py-3">
      <Avatar name={m.name} photo={avatarUrl(m.id, m.avatar_v)} />
      <span className="min-w-0 flex-1">
        {m.role === 'employee' ? (
          <Link href={`/people/${m.id}`} className="block break-words text-body text-ink after:absolute after:inset-0 md:text-sub">
            {m.name}
          </Link>
        ) : (
          <span className="block break-words text-body text-ink md:text-sub">{m.name}</span>
        )}
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-foot text-muted">
          <span>{m.role === 'founder' ? 'Co-Founder' : (m.job_title ?? 'Employee')}</span>
          {m.role === 'employee' && !m.joined && m.active && <Badge tone="soon">Invite not opened</Badge>}
          {m.open_tasks > 0 && <span>{m.open_tasks} open</span>}
          {m.overdue_tasks > 0 && <Badge tone="late">{m.overdue_tasks} overdue</Badge>}
        </span>
      </span>
      {m.role === 'employee' && <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />}
    </li>
  )

  return (
    <>
      <PageHeader
        back={{ href: '/', label: 'Overview' }}
        title="Team"
        description="Employees sign in at team.onezerolabs.in and see only their own tasks, goals, projects and documents."
        action={add}
      />
      <div className="space-y-4">
        <Card title="Employees" count={employees.length}>
          {employees.length ? (
            <ul className="rows">{employees.map(row)}</ul>
          ) : (
            <Empty title="No employees yet" action={add}>
              Add someone and send them their link. They choose their own password, and you give them tasks, goals, projects and documents from here.
            </Empty>
          )}
        </Card>
        <Card title="Founders" count={founders.length}>
          <ul className="rows">{founders.map(row)}</ul>
        </Card>
        {off.length > 0 && (
          <Card title="Switched off" count={off.length}>
            <ul className="rows">{off.map(row)}</ul>
          </Card>
        )}
      </div>
    </>
  )
}
