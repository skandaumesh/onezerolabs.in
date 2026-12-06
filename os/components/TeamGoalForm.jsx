'use client'

import { useState } from 'react'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/forms'
import { BUTTON_DANGER, BUTTON_PRIMARY, Field, Input, Select, Switch } from '@/components/ui'
import { createMyGoal, removeMyGoal } from '@/lib/actions/team'
import { GOAL_PERIODS, PERIOD } from '@/lib/goals.mjs'

const UNITS = ['tasks', 'pages', 'posts', 'videos', 'designs', 'calls', 'hours']

/** A goal of their own, for the period being looked at. Goes in a sheet. */
export function TeamGoalForm({ period, on }) {
  const [chosen, setChosen] = useState(period)
  return (
    <ActionForm action={createMyGoal} reset success="Goal added" className="grid grid-cols-2 gap-3 px-4 pb-4 pt-1">
      <input type="hidden" name="on" value={on} />
      <div className="col-span-2">
        <Input name="title" required aria-label="Goal" placeholder="Finish the homepage design" autoComplete="off" data-autofocus />
      </div>
      <div className="col-span-2">
        <Field label="Goal for a">
          <Select
            name="period"
            value={chosen}
            onChange={(e) => setChosen(e.target.value)}
            options={GOAL_PERIODS.map((p) => ({ value: p.value, label: p.noun[0].toUpperCase() + p.noun.slice(1) }))}
          />
        </Field>
      </div>
      <Field label="Target" hint="Leave empty for a goal that is simply done or not.">
        <Input name="target" inputMode="decimal" autoComplete="off" placeholder="5" />
      </Field>
      <Field label="Counted in">
        <Input name="unit" list="team-goal-units" autoComplete="off" placeholder="tasks" />
        <datalist id="team-goal-units">
          {UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </Field>
      <div className="col-span-2">
        <Switch name="repeats" label={`Repeat every ${PERIOD[chosen].noun}`} hint={`Starts afresh each ${PERIOD[chosen].noun}. Earlier results are kept.`} />
      </div>
      <div className="col-span-2">
        <Submit className={`${BUTTON_PRIMARY} w-full`}>Add goal</Submit>
      </div>
    </ActionForm>
  )
}

/** For a goal they set themselves: take it off from this period on. */
export function TeamGoalRemove({ goal, start, periodPhrase }) {
  return (
    <div className="space-y-3 px-4 pb-4 pt-1">
      <p className="text-sub text-ink2">{goal.title}</p>
      <ActionForm action={removeMyGoal} closeOnSuccess success="Goal removed" errorTitle="Couldn’t Remove">
        <input type="hidden" name="id" value={goal.id} />
        <input type="hidden" name="period_start" value={start} />
        <ConfirmSubmit
          title="Remove Goal?"
          message={goal.repeats ? `It stops from ${periodPhrase} on. Earlier results are kept.` : 'It comes off your goals.'}
          confirm="Remove"
          className={`${BUTTON_DANGER} w-full`}
        >
          Remove goal
        </ConfirmSubmit>
      </ActionForm>
    </div>
  )
}
