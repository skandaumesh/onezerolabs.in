/* The Schedules calendar: a month, a day's list, and the rows in it. No hooks, so server pages use them directly. */

import Link from 'next/link'
import { ChevronLeft, ChevronRight, ListChecks, MapPin, Repeat } from 'lucide-react'
import { JoinMeet } from '@/components/MeetField'
import { BUTTON_TEXT, Card } from '@/components/ui'
import { monthGrid, monthName, shiftMonth, WEEKDAYS } from '@/lib/calendar.mjs'
import { RECURRENCE_LABEL } from '@/lib/constants.mjs'
import { formatTime } from '@/lib/dates.mjs'
import { longDay, shortTime } from '@/lib/schedules.mjs'

const ARROW = 'press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fill text-ink hover:bg-fill-hover'

// Schedules in the accent colour, meetings from Tasks in Meet's green, as a phone calendar colours each calendar.
const BAR = { schedule: 'bg-accent', meeting: 'bg-good' }
const CHIP = { schedule: 'bg-accent/10 text-accent', meeting: 'bg-good-soft text-good' }

/** What the calendar's colours mean. */
export function Legend() {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-3.5 pt-2.5 text-foot text-muted">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${BAR.schedule}`} />
        Schedules
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${BAR.meeting}`} />
        Meetings from Tasks
      </span>
    </p>
  )
}

/**
 * A month. Tapping a day shows its list. On a phone a day has a dot for each
 * thing on it; on a computer, the first three by name, each opening its page.
 */
export function MonthCalendar({ month, items, today, selected, href }) {
  const byDay = {}
  for (const i of items) (byDay[i.day] ??= []).push(i)
  return (
    <Card>
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
        <h2 className="min-w-0 text-headline text-ink">{monthName(month)}</h2>
        <div className="flex items-center gap-1.5">
          {selected !== today && (
            <Link href={href({ month: today.slice(0, 7), day: today })} className={`${BUTTON_TEXT} mr-1.5`}>
              Today
            </Link>
          )}
          <Link href={href({ month: shiftMonth(month, -1), day: null })} aria-label="Previous month" className={ARROW}>
            <ChevronLeft size={18} aria-hidden="true" />
          </Link>
          <Link href={href({ month: shiftMonth(month, 1), day: null })} aria-label="Next month" className={ARROW}>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-7 border-t border-[color:var(--line)] text-center text-cap font-medium text-muted">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1.5">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {monthGrid(month)
          .flat()
          .map((day) => {
            const inMonth = day.slice(0, 7) === month
            const list = byDay[day] ?? []
            const isSelected = day === selected
            const number =
              isSelected && day === today
                ? 'bg-accent-fill font-semibold text-white'
                : isSelected
                  ? 'bg-ink font-semibold text-canvas'
                  : day === today
                    ? 'font-semibold text-accent'
                    : 'text-ink2'
            return (
              <div
                key={day}
                className={`relative min-h-[3.5rem] border-t border-[color:var(--line)] p-1 md:min-h-[6.5rem] md:p-1.5 [&:not(:nth-child(7n+1))]:border-l ${inMonth ? '' : 'opacity-40'}`}
              >
                <Link
                  href={href({ month: day.slice(0, 7), day })}
                  aria-label={`${longDay(day, today)}${list.length ? `, ${list.length} on the calendar` : ''}`}
                  aria-current={isSelected ? 'date' : undefined}
                  className={`press absolute inset-0 ${isSelected ? 'bg-fill/60' : 'hover:bg-fill/40'}`}
                />
                <div className="pointer-events-none relative mb-1 flex justify-center md:justify-start">
                  <span className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-foot tabular-nums ${number}`}>{Number(day.slice(8))}</span>
                </div>
                {list.length > 0 && (
                  <div aria-hidden="true" className="pointer-events-none relative flex justify-center gap-0.5 md:hidden">
                    {list.slice(0, 3).map((i) => (
                      <span key={i.key} className={`h-1.5 w-1.5 rounded-full ${BAR[i.kind]} ${i.done ? 'opacity-40' : ''}`} />
                    ))}
                  </div>
                )}
                <ul className="pointer-events-none relative hidden space-y-1 md:block">
                  {list.slice(0, 3).map((i) => (
                    <li key={i.key}>
                      <Link
                        href={i.href}
                        title={i.start ? `${formatTime(i.start)} ${i.title}` : i.title}
                        className={`press pointer-events-auto relative z-10 flex items-center gap-1 truncate rounded-md px-1 py-0.5 text-[0.6875rem] leading-tight ${CHIP[i.kind]} ${i.done ? 'line-through opacity-60' : ''}`}
                      >
                        {i.start && <span className="shrink-0 font-semibold tabular-nums">{shortTime(i.start)}</span>}
                        <span className="truncate">{i.title}</span>
                      </Link>
                    </li>
                  ))}
                  {list.length > 3 && <li className="px-1 text-[0.6875rem] text-muted">{list.length - 3} more</li>}
                </ul>
              </div>
            )
          })}
      </div>
      <div className="border-t border-[color:var(--line)]">
        <Legend />
      </div>
    </Card>
  )
}

/** One thing on the calendar: when, what, where and whose, with Join for a Meet link. */
export function ScheduleItemRow({ item }) {
  const detail = [
    item.kind === 'meeting' && { icon: ListChecks, text: 'Meeting from Tasks' },
    item.place && { icon: MapPin, text: item.place },
    item.repeats !== 'none' && item.kind === 'schedule' && { icon: Repeat, text: RECURRENCE_LABEL[item.repeats] },
    item.who && { text: item.who },
  ].filter(Boolean)
  return (
    <li className="row-press relative flex items-stretch gap-3 px-4 py-3">
      <span aria-hidden="true" className={`w-1 shrink-0 rounded-full ${BAR[item.kind]} ${item.done ? 'opacity-40' : ''}`} />
      <span className="w-[4.25rem] shrink-0 pt-px text-foot tabular-nums text-ink2">
        {item.start ? formatTime(item.start) : 'All day'}
        {item.end && <span className="block text-muted">{formatTime(item.end)}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <Link href={item.href} className={`block break-words text-body after:absolute after:inset-0 md:text-sub ${item.done ? 'text-muted line-through' : 'text-ink'}`}>
          {item.title}
        </Link>
        {detail.length > 0 && (
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-foot text-muted">
            {detail.map(({ icon: Icon, text }) => (
              <span key={text} className="inline-flex min-w-0 items-center gap-1 break-words">
                {Icon && <Icon size={12} aria-hidden="true" className="shrink-0" />}
                {text}
              </span>
            ))}
          </span>
        )}
      </span>
      {!item.done && item.meetLink && (
        <span className="self-center">
          <JoinMeet link={item.meetLink} compact />
        </span>
      )}
    </li>
  )
}
