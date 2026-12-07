import { notFound } from 'next/navigation'
import { CalendarDays, Clock, MapPin, NotebookText, Repeat, UserRound } from 'lucide-react'
import { ActionForm, ConfirmSubmit } from '@/components/forms'
import { JoinMeet } from '@/components/MeetField'
import { ScheduleForm } from '@/components/ScheduleForm'
import { BUTTON_DANGER, Card, PageHeader } from '@/components/ui'
import { deleteSchedule } from '@/lib/actions/schedules'
import { getUser, requireUser } from '@/lib/auth'
import { RECURRENCE_LABEL } from '@/lib/constants.mjs'
import { formatDay, isValidDay, todayIST } from '@/lib/dates.mjs'
import { isUuid } from '@/lib/forms'
import { getSchedule, listUsers } from '@/lib/queries'
import { longDay, occurrences, timeRange } from '@/lib/schedules.mjs'

export async function generateMetadata({ params }) {
  const { id } = await params
  const schedule = (await getUser()) && isUuid(id) ? await getSchedule(id) : null
  return { title: schedule?.title ?? 'Schedule' }
}

function Fact({ icon: Icon, children }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Icon size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-muted" />
      <span className="min-w-0 flex-1 whitespace-pre-line break-words text-body text-ink md:text-sub">{children}</span>
    </li>
  )
}

/** One schedule: when and where it is, whose it is, and its details to change. */
export default async function SchedulePage({ params, searchParams }) {
  await requireUser()
  const { id } = await params
  const schedule = isUuid(id) ? await getSchedule(id) : null
  if (!schedule) notFound()
  const today = todayIST()
  const users = await listUsers()

  // Opened from one day of a repeating schedule, it shows that day and goes back to it.
  const { on } = await searchParams
  const day = isValidDay(on ?? '') && occurrences(schedule, on, on).length ? on : schedule.starts_on
  const repeating = schedule.repeats !== 'none'

  return (
    <>
      <PageHeader
        back={{ href: `/schedules?month=${day.slice(0, 7)}&day=${day}`, label: 'Schedules' }}
        title={schedule.title}
        action={schedule.meet_link ? <JoinMeet link={schedule.meet_link} /> : null}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <Card>
            <ul className="rows">
              <Fact icon={CalendarDays}>{longDay(day, today)}</Fact>
              <Fact icon={Clock}>{timeRange(schedule.start_time, schedule.end_time)}</Fact>
              {repeating && (
                <Fact icon={Repeat}>
                  {RECURRENCE_LABEL[schedule.repeats]}, from {formatDay(schedule.starts_on, today)}
                  {schedule.repeat_until ? ` until ${formatDay(schedule.repeat_until, today)}` : ''}
                </Fact>
              )}
              {schedule.place && <Fact icon={MapPin}>{schedule.place}</Fact>}
              {schedule.owner_name && (
                <Fact icon={UserRound}>
                  For {schedule.owner_name === 'Both' ? 'you both' : schedule.owner_name}
                  {schedule.created_by_name ? <span className="text-muted"> · added by {schedule.created_by_name}</span> : null}
                </Fact>
              )}
              {schedule.notes && <Fact icon={NotebookText}>{schedule.notes}</Fact>}
            </ul>
          </Card>
          <p className="mt-2 px-1 text-foot text-muted">
            {schedule.start_time ? 'A reminder goes off on the phone 15 minutes before it starts.' : 'A reminder goes off on the phone at 9 that morning.'}
          </p>
        </div>

        <div className="min-w-0 space-y-4">
          <Card title="Details">
            <ScheduleForm users={users} schedule={schedule} />
          </Card>
          <ActionForm action={deleteSchedule} errorTitle="Couldn’t Delete">
            <input type="hidden" name="id" value={schedule.id} />
            <ConfirmSubmit
              title="Delete Schedule?"
              message={repeating ? 'Every day it repeats comes off the calendar, for both of you.' : 'It comes off the calendar for both of you.'}
              className={BUTTON_DANGER}
            >
              Delete schedule
            </ConfirmSubmit>
          </ActionForm>
        </div>
      </div>
    </>
  )
}
