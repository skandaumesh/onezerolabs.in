import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { GoalRow } from '@/components/GoalRow'
import { SheetButton } from '@/components/Sheet'
import { TeamGoalForm, TeamGoalRemove } from '@/components/TeamGoalForm'
import { BUTTON_PRIMARY, BUTTON_TEXT, Card, Empty, PageHeader, Tabs } from '@/components/ui'
import { stepMyGoal } from '@/lib/actions/team'
import { requireMember } from '@/lib/auth'
import { isValidDay, todayIST } from '@/lib/dates.mjs'
import { goalState, GOAL_PERIODS, PERIOD, periodLabel, periodStart, shiftPeriod } from '@/lib/goals.mjs'
import { listMyGoals } from '@/lib/queries'

export const metadata = { title: 'Goals' }

const ARROW = 'press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill text-ink hover:bg-fill-hover'

const phraseFor = (name, period) =>
  [PERIOD[period].current, PERIOD[period].previous, PERIOD[period].next].includes(name) ? name.toLowerCase() : name

/** Their goals for a day, a week, a month or a year: ones they set, and ones a founder set for them. */
export default async function TeamGoalsPage({ searchParams }) {
  const user = await requireMember()
  const today = todayIST()
  const params = await searchParams
  const period = PERIOD[params.period] ? params.period : 'day'
  const start = periodStart(period, isValidDay(params.on ?? '') ? params.on : today)
  const current = periodStart(period, today)
  const label = periodLabel(period, start, today)
  const phrase = phraseFor(label.name, period)
  const href = (p, on) => `/team/goals?period=${p}${on && on !== periodStart(p, today) ? `&on=${on}` : ''}`

  const goals = await listMyGoals(user.id, period, start)
  const doneCount = goals.filter((g) => goalState(g).done).length
  const fromFounders = goals.filter((g) => g.created_by !== user.id)
  const own = goals.filter((g) => g.created_by === user.id)

  const addGoal = (
    <SheetButton label="Add goal" title="New Goal" className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
      <TeamGoalForm period={period} on={start} />
    </SheetButton>
  )
  const rows = (list) => (
    <ul className="rows pb-1">
      {list.map((goal) => (
        <GoalRow
          key={goal.id}
          goal={goal}
          period={period}
          start={start}
          periodPhrase={phrase}
          stepAction={stepMyGoal}
          sheet={goal.created_by === user.id ? <TeamGoalRemove goal={goal} start={start} periodPhrase={phrase} /> : null}
        />
      ))}
    </ul>
  )

  return (
    <>
      <PageHeader back={{ href: '/team', label: 'My Day' }} title="Goals" action={addGoal} />
      <div className="mb-4">
        <Tabs label="Goal period" active={period} items={GOAL_PERIODS.map((p) => ({ value: p.value, label: p.label, href: href(p.value) }))} />
      </div>

      <section aria-label="Period" className="card-surface mb-4 rounded-card bg-surface p-4 md:p-5">
        <div className="flex items-center gap-3">
          <Link href={href(period, shiftPeriod(period, start, -1))} aria-label={`Previous ${PERIOD[period].noun}`} className={ARROW}>
            <ChevronLeft size={20} aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1 text-center">
            <h2 className="break-words text-title text-ink">{label.name}</h2>
            {label.detail && <p className="mt-0.5 text-foot text-muted">{label.detail}</p>}
          </div>
          <Link href={href(period, shiftPeriod(period, start, 1))} aria-label={`Next ${PERIOD[period].noun}`} className={ARROW}>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
        </div>
        {goals.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-baseline justify-between text-foot">
              <span className="font-medium text-ink">
                {doneCount} of {goals.length} done
              </span>
              <span className="text-muted tabular-nums">{Math.round((doneCount / goals.length) * 100)}%</span>
            </div>
            <div role="progressbar" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={goals.length} aria-label="Goals done" className="h-1.5 overflow-hidden rounded-full bg-fill">
              <div className="bar h-full rounded-full bg-good" style={{ transform: `translateX(${(doneCount / goals.length) * 100 - 100}%)` }} />
            </div>
          </div>
        )}
        {start !== current && (
          <div className="mt-3 text-center">
            <Link href={href(period)} className={BUTTON_TEXT}>
              Back to {PERIOD[period].current.toLowerCase()}
            </Link>
          </div>
        )}
      </section>

      {goals.length ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {fromFounders.length > 0 && (
            <Card title="Set for you" count={fromFounders.length}>
              {rows(fromFounders)}
            </Card>
          )}
          {own.length > 0 && (
            <Card title="Your own" count={own.length}>
              {rows(own)}
            </Card>
          )}
        </div>
      ) : (
        <Card>
          <Empty title={`No goals for ${phrase}`} action={addGoal}>
            Set what you want done {start === current ? phrase : `in this ${PERIOD[period].noun}`}. A founder can set goals for you too, and you tick them off here.
          </Empty>
        </Card>
      )}
    </>
  )
}
