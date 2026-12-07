'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { RECURRENCES } from '@/lib/constants.mjs'
import { sql } from '@/lib/db.mjs'
import { day, oneOf, text, time, uuid } from '@/lib/forms'
import { parseMeetLink } from '@/lib/meet.mjs'
import { scheduleChanged, schedulesMoved } from '@/lib/notify'

// What a notice about a schedule needs to know.
const NOTICE_FIELDS = `id, title, starts_on, to_char(start_time, 'HH24:MI') AS start_time, place, owner_id, for_both`

/** One founder or both, from the "For" choice. */
const owner = (form) =>
  text(form, 'owner_id') === 'both' ? { ownerId: null, forBoth: true } : { ownerId: uuid(form, 'owner_id'), forBoth: false }

const readSchedule = (form) => {
  const title = text(form, 'title')
  const startsOn = day(form, 'starts_on')
  const startTime = time(form, 'start_time')
  const endTime = time(form, 'end_time')
  const repeats = oneOf(form, 'repeats', RECURRENCES, 'none')
  const repeatUntil = repeats === 'none' ? null : day(form, 'repeat_until')
  if (!title) return { error: 'Say what it is.' }
  if (!startsOn) return { error: 'Choose the day.' }
  if (endTime && !startTime) return { error: 'Choose when it starts as well as when it ends.' }
  if (endTime && endTime <= startTime) return { error: 'It has to end after it starts.' }
  if (repeatUntil && repeatUntil < startsOn) return { error: 'It can only stop repeating after its first day.' }
  const meet = parseMeetLink(text(form, 'meet_link'))
  if (meet.error) return { error: meet.error }
  return { title, startsOn, startTime, endTime, repeats, repeatUntil, place: text(form, 'place'), meetLink: meet.link, notes: text(form, 'notes'), ...owner(form) }
}

export async function createSchedule(_prev, form) {
  const user = await requireUser()
  const s = readSchedule(form)
  if (s.error) return s
  const [row] = await sql(
    `INSERT INTO schedules (title, starts_on, start_time, end_time, place, meet_link, notes, repeats, repeat_until, owner_id, for_both, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING ${NOTICE_FIELDS}`,
    [s.title, s.startsOn, s.startTime, s.endTime, s.place, s.meetLink, s.notes, s.repeats, s.repeatUntil, s.ownerId, s.forBoth, user.id]
  )
  await scheduleChanged(user, row)
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function updateSchedule(_prev, form) {
  const user = await requireUser()
  const id = uuid(form, 'id')
  const s = readSchedule(form)
  if (s.error) return s
  const [before] = id ? await sql(`SELECT ${NOTICE_FIELDS} FROM schedules WHERE id = $1`, [id]) : []
  if (!before) return { error: 'This schedule is no longer on the calendar.' }
  const [row] = await sql(
    `UPDATE schedules
     SET title = $2, starts_on = $3, start_time = $4, end_time = $5, place = $6, meet_link = $7, notes = $8,
         repeats = $9, repeat_until = $10, owner_id = $11, for_both = $12
     WHERE id = $1 RETURNING ${NOTICE_FIELDS}`,
    [id, s.title, s.startsOn, s.startTime, s.endTime, s.place, s.meetLink, s.notes, s.repeats, s.repeatUntil, s.ownerId, s.forBoth]
  )
  if (row) await scheduleChanged(user, row, before)
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function deleteSchedule(_prev, form) {
  await requireUser()
  const id = uuid(form, 'id')
  const [gone] = id ? await sql('DELETE FROM schedules WHERE id = $1 RETURNING id', [id]) : []
  // Its notices go too, so nobody taps one into a missing page.
  if (gone) await sql('DELETE FROM notifications WHERE url = $1', [`/schedules/${id}`])
  await schedulesMoved()
  revalidatePath('/', 'layout')
  redirect('/schedules')
}
