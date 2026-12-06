import { NextResponse } from 'next/server'
import { getUser, isFounder } from '@/lib/auth'
import { contentRemindersFor } from '@/lib/content.mjs'
import { listContentToRemind, listEventsToRemind, listTasksToRemind, listUsers } from '@/lib/queries'
import { AHEAD_DAYS, eventRemindersFor, remindersFor } from '@/lib/reminders.mjs'

export const dynamic = 'force-dynamic'

/**
 * The signed-in person's reminders for the next 30 days. A founder gets tasks
 * when they are due, events the day before they start, and each day's planned
 * post at 5 pm. An employee gets only their own tasks, opening in their
 * workspace. The Android app sets an alarm for each, replacing the ones it set
 * before, so a moved or finished task stops reminding.
 */
export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Signed out' }, { status: 401 })
  const now = Date.now()

  if (!isFounder(user)) {
    // "Both" is the founders' own; an employee is reminded only of their tasks.
    const tasks = (await listTasksToRemind(AHEAD_DAYS)).filter((t) => !t.for_both)
    const reminders = remindersFor(tasks, user.id, now).map((r) => ({ ...r, url: r.url.replace(/^\/tasks\//, '/team/tasks/') }))
    return NextResponse.json({ reminders }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  const [tasks, events, posts, users] = await Promise.all([listTasksToRemind(AHEAD_DAYS), listEventsToRemind(AHEAD_DAYS), listContentToRemind(AHEAD_DAYS), listUsers()])
  const reminders = [...remindersFor(tasks, user.id, now), ...eventRemindersFor(events, now), ...contentRemindersFor(posts, user.id, users, now)].sort((a, b) => a.at - b.at)
  return NextResponse.json(
    { reminders },
    { headers: { 'Cache-Control': 'private, no-store' } }
  )
}
