import Link from 'next/link'
import { CalendarDays, List } from 'lucide-react'
import { ScheduleForm } from '@/components/ScheduleForm'
import { MonthCalendar, ScheduleItemRow } from '@/components/ScheduleViews'
import { SheetButton } from '@/components/Sheet'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, Card, Empty, PageHeader, Tabs } from '@/components/ui'
import { requireUser } from '@/lib/auth'
import { gridRange, monthFrom } from '@/lib/calendar.mjs'
import { addDays, isValidDay, todayIST } from '@/lib/dates.mjs'
import { isUuid } from '@/lib/forms'
import { listMeetingsBetween, listSchedulesBetween, listUsers } from '@/lib/queries'
import { calendarItems, dayHeading } from '@/lib/schedules.mjs'

export const metadata = { title: 'Schedules' }

// How far ahead the List view looks.
const LIST_DAYS = 60

/**
 * One calendar of everything on the founders' days: schedules added here, and
 * every task marked as a meeting, on its date. Month shows a month with the
 * chosen day's list beside it; List shows what is coming up, day by day.
 */
export default async function SchedulesPage({ searchParams }) {
  const user = await requireUser()
  const params = await searchParams
  const today = todayIST()

  const view = params.view === 'list' ? 'list' : 'month'
  const who = params.who === 'both' || isUuid(params.who) ? params.who : 'all'
  const month = monthFrom(params.month, today)
  const selected = isValidDay(params.day ?? '') && params.day.slice(0, 7) === month ? params.day : today.slice(0, 7) === month ? today : `${month}-01`
  const ownerId = isUuid(who) ? who : null
  const bothOnly = who === 'both'
  const range = view === 'list' ? { from: today, to: addDays(today, LIST_DAYS - 1) } : gridRange(month)

  const [users, schedules, meetings] = await Promise.all([
    listUsers(),
    listSchedulesBetween(range.from, range.to, ownerId, bothOnly),
    listMeetingsBetween(range.from, range.to, ownerId, bothOnly),
  ])
  const items = calendarItems({ schedules, meetings, ...range })

  const href = (next) => {
    const q = new URLSearchParams({ view, who, month, day: selected })
    for (const [key, value] of Object.entries(next)) value === null ? q.delete(key) : q.set(key, value)
    if (q.get('view') === 'month') q.delete('view')
    if (q.get('who') === 'all') q.delete('who')
    if (q.get('view') === 'list') {
      q.delete('month')
      q.delete('day')
    }
    const query = q.toString()
    return query ? `/schedules?${query}` : '/schedules'
  }
  const people = [
    { value: 'all', label: 'Everyone', href: href({ who: 'all' }) },
    { value: user.id, label: 'Mine', href: href({ who: user.id }) },
    ...users.filter((u) => u.id !== user.id).map((u) => ({ value: u.id, label: u.name, href: href({ who: u.id }) })),
    { value: 'both', label: 'Both', href: href({ who: 'both' }) },
  ]

  const addFor = (day, primary = true) => (
    <SheetButton label="Add" title="New Schedule" className={`${primary ? BUTTON_PRIMARY : BUTTON_SECONDARY} whitespace-nowrap`}>
      <ScheduleForm users={users} defaultDay={day} defaultOwner={bothOnly ? 'both' : user.id} />
    </SheetButton>
  )

  const dayItems = items.filter((i) => i.day === selected)
  const upcoming = []
  for (const item of items) {
    const group = upcoming.at(-1)?.day === item.day ? upcoming.at(-1) : upcoming[upcoming.push({ day: item.day, items: [] }) - 1]
    group.items.push(item)
  }

  return (
    <>
      <PageHeader
        back={{ href: '/', label: 'Overview' }}
        title="Schedules"
        description="Everything on your days. A task marked as a meeting shows here by itself."
        action={addFor(view === 'month' ? selected : today)}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Tabs label="Whose schedules" active={who} items={people} />
        <nav aria-label="View" className="inline-flex gap-0.5 rounded-[0.9rem] bg-fill p-0.5">
          {[
            { value: 'month', label: 'Month', icon: CalendarDays },
            { value: 'list', label: 'List', icon: List },
          ].map(({ value, label, icon: Icon }) => (
            <Link
              key={value}
              href={href({ view: value })}
              aria-current={view === value ? 'page' : undefined}
              className={`press inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-sub ${view === value ? 'bg-thumb font-medium text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-ink2'}`}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {view === 'month' ? (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <MonthCalendar month={month} items={items} today={today} selected={selected} href={href} />
          <Card title={dayHeading(selected, today)} count={dayItems.length || undefined}>
            {dayItems.length ? (
              <ul className="rows">
                {dayItems.map((item) => (
                  <ScheduleItemRow key={item.key} item={item} />
                ))}
              </ul>
            ) : (
              <Empty title="Nothing on this day" action={addFor(selected, false)} />
            )}
          </Card>
        </div>
      ) : upcoming.length ? (
        <div className="mx-auto max-w-2xl space-y-4">
          {upcoming.map((group) => (
            <Card key={group.day} title={dayHeading(group.day, today)} count={group.items.length}>
              <ul className="rows">
                {group.items.map((item) => (
                  <ScheduleItemRow key={item.key} item={item} />
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <Empty title="Nothing coming up" action={addFor(today)}>
            Add a schedule, or mark a task as a meeting and give it a date. Both show here.
          </Empty>
        </Card>
      )}
    </>
  )
}
