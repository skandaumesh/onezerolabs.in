'use client'

import { useState } from 'react'
import { ActionForm, Submit } from '@/components/forms'
import { MeetLinkField } from '@/components/MeetField'
import { BUTTON_PRIMARY, Field, Input, Select, Textarea } from '@/components/ui'
import { createSchedule, updateSchedule } from '@/lib/actions/schedules'
import { RECURRENCES } from '@/lib/constants.mjs'

const forOptions = (users) => [...users.map((u) => ({ value: u.id, label: u.name })), { value: 'both', label: 'Both' }]

/**
 * Adds something to the Schedules calendar, or edits it. Goes in a sheet, or on
 * a schedule's page. Without times it takes the whole day.
 */
export function ScheduleForm({ users, defaultDay, defaultOwner, schedule = null }) {
  const editing = Boolean(schedule)
  const [repeats, setRepeats] = useState(schedule?.repeats ?? 'none')
  return (
    <ActionForm
      action={editing ? updateSchedule : createSchedule}
      reset={!editing}
      closeOnSuccess={!editing}
      success={editing ? 'Saved' : 'Added to Schedules'}
      onReset={() => setRepeats(schedule?.repeats ?? 'none')}
      className={editing ? 'grid grid-cols-2 gap-3 p-4 pt-2' : 'grid grid-cols-2 gap-3 px-4 pb-4 pt-1'}
    >
      {editing && <input type="hidden" name="id" value={schedule.id} />}
      <div className="col-span-2">
        {editing ? (
          <Field label="Title">
            <Input name="title" required autoComplete="off" defaultValue={schedule.title} />
          </Field>
        ) : (
          <Input name="title" required aria-label="What" placeholder="What’s on? A client visit, travel, a class" autoComplete="off" data-autofocus />
        )}
      </div>
      <div className="col-span-2">
        <Field label="Day">
          <Input type="date" name="starts_on" required defaultValue={schedule?.starts_on ?? defaultDay} />
        </Field>
      </div>
      <Field label="Starts">
        <Input type="time" name="start_time" defaultValue={schedule?.start_time ?? ''} />
      </Field>
      <Field label="Ends">
        <Input type="time" name="end_time" defaultValue={schedule?.end_time ?? ''} />
      </Field>
      <p className="col-span-2 -mt-1 text-foot text-muted">Leave the times empty for something that takes all day.</p>
      <Field label="For">
        <Select name="owner_id" defaultValue={schedule ? (schedule.for_both ? 'both' : (schedule.owner_id ?? '')) : defaultOwner} options={forOptions(users)} />
      </Field>
      <Field label="Repeats">
        <Select name="repeats" defaultValue={schedule?.repeats ?? 'none'} onChange={(e) => setRepeats(e.currentTarget.value)} options={RECURRENCES} />
      </Field>
      {repeats !== 'none' && (
        <div className="col-span-2">
          <Field label="Until" hint="Leave it empty to keep repeating.">
            <Input type="date" name="repeat_until" defaultValue={schedule?.repeat_until ?? ''} />
          </Field>
        </div>
      )}
      <div className="col-span-2">
        <Field label="Where">
          <Input name="place" autoComplete="off" placeholder="Office, a client’s place, or a city" defaultValue={schedule?.place ?? ''} />
        </Field>
      </div>
      <div className="col-span-2">
        <MeetLinkField defaultValue={schedule?.meet_link ?? ''} hint="If it happens on Google Meet. Paste the link, or tap New Meet to make one." />
      </div>
      <div className="col-span-2">
        <Field label="Notes">
          <Textarea name="notes" rows={2} placeholder="Anything to remember for it" defaultValue={schedule?.notes ?? ''} />
        </Field>
      </div>
      <div className="col-span-2">
        <Submit className={`${BUTTON_PRIMARY} w-full`}>{editing ? 'Save' : 'Add to Schedules'}</Submit>
      </div>
    </ActionForm>
  )
}
