import 'server-only'

import { after } from 'next/server'
import { todayIST } from '@/lib/dates.mjs'
import { sql } from '@/lib/db.mjs'
import { whenText } from '@/lib/parse-task.mjs'
import { pushTo } from '@/lib/push.mjs'
import { assignmentNotices } from '@/lib/reminders.mjs'
import { scheduleNotices } from '@/lib/schedules.mjs'

const allUserIds = async () => (await sql('SELECT id FROM users WHERE active')).map((u) => u.id)

/** The founders: who "both" means, for a task, a meeting or an event. Never employees. */
const founders = () => sql(`SELECT id, name FROM users WHERE role = 'founder'`)

/** Where a notice about a task takes someone: their own workspace for an employee. */
const taskUrl = (task, role) => (role === 'employee' ? `/team/tasks/${task.id}` : `/tasks/${task.id}`)

/**
 * After a task is added or changed: tells anyone newly given it, in the app and
 * on their phone, and has every phone set its reminders again. Pushes go after
 * the response, so saving never waits on Google.
 */
export async function taskChanged(actor, task, before = null) {
  const people = await sql('SELECT id, role FROM users WHERE active')
  const roles = new Map(people.map((p) => [p.id, p.role]))
  // Only the founders are "both"; an employee hears only about a task given to them.
  const notices = task
    ? assignmentNotices({ actor, task, before, users: await founders() })
        .filter((n) => roles.has(n.userId))
        .map((n) => ({ ...n, url: taskUrl(task, roles.get(n.userId)) }))
    : []
  const body = task ? [task.title, whenText(task.due_date, task.due_time, todayIST()), task.meet_link ? 'Google Meet' : null].filter(Boolean).join(' · ') : null

  const saved = []
  for (const n of notices) {
    const [row] = await sql(
      `INSERT INTO notifications (user_id, kind, title, body, url, actor_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [n.userId, n.kind, n.title, body, n.url, actor.id]
    )
    saved.push({ ...n, id: row.id })
  }

  after(async () => {
    for (const n of saved) await pushTo([n.userId], { type: 'notify', id: n.id, title: n.title, body: body ?? '', url: n.url })
    await pushTo(people.map((u) => u.id), { type: 'sync' })
  })
}

/** After a task is ticked off or deleted: only the reminders change. */
export async function tasksMoved() {
  const ids = await allUserIds()
  after(() => pushTo(ids, { type: 'sync' }))
}

/**
 * After an event is added or changed. A new upcoming event is news for the other
 * founder; any change has the phones set their day-before reminders again.
 */
export async function eventChanged(actor, event, isNew) {
  const today = todayIST()
  // Events are the founders' own: employees are never told about them.
  const users = await founders()
  const saved = []
  if (isNew && event && event.happened_on >= today) {
    const when = whenText(event.happened_on, event.start_time, today)
    const body = [event.title, when, event.place].filter(Boolean).join(' · ')
    const title = `${actor.name} added an upcoming event`
    for (const u of users.filter((u) => u.id !== actor.id)) {
      const [row] = await sql(
        `INSERT INTO notifications (user_id, kind, title, body, url, actor_id) VALUES ($1, 'event', $2, $3, $4, $5) RETURNING id`,
        [u.id, title, body, `/events/${event.id}`, actor.id]
      )
      saved.push({ id: row.id, userId: u.id, title, body, url: `/events/${event.id}` })
    }
  }
  after(async () => {
    for (const n of saved) await pushTo([n.userId], { type: 'notify', id: n.id, title: n.title, body: n.body, url: n.url })
    await pushTo(users.map((u) => u.id), { type: 'sync' })
  })
}

/** After the content calendar changes: phones set their 5 pm reminders again. */
export async function contentChanged() {
  const ids = await allUserIds()
  after(() => pushTo(ids, { type: 'sync' }))
}

/**
 * After a schedule is added or changed: tells a founder newly put on it, in the
 * app and on their phone, and has the founders' phones set their reminders again.
 */
export async function scheduleChanged(actor, schedule, before = null) {
  const users = await founders()
  const notices = scheduleNotices({ actor, schedule, before, users })
  const body = [schedule.title, whenText(schedule.starts_on, schedule.start_time, todayIST()), schedule.place].filter(Boolean).join(' · ')
  const saved = []
  for (const n of notices) {
    const [row] = await sql(
      `INSERT INTO notifications (user_id, kind, title, body, url, actor_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [n.userId, n.kind, n.title, body, n.url, actor.id]
    )
    saved.push({ ...n, id: row.id })
  }
  after(async () => {
    for (const n of saved) await pushTo([n.userId], { type: 'notify', id: n.id, title: n.title, body, url: n.url })
    await pushTo(users.map((u) => u.id), { type: 'sync' })
  })
}

/** After a schedule is deleted: only the founders' reminders change. */
export async function schedulesMoved() {
  const ids = (await founders()).map((u) => u.id)
  after(() => pushTo(ids, { type: 'sync' }))
}
