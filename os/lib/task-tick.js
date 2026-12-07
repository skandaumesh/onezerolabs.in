import 'server-only'

import { todayIST } from '@/lib/dates.mjs'
import { sql, tx } from '@/lib/db.mjs'

const INTERVAL = { daily: '1 day', weekly: '1 week', monthly: '1 month', yearly: '1 year' }

/**
 * Ticks a task off, or opens it again if it is already done. Ticking off a
 * repeating task adds its next one. Shared by the founders' OS and the team
 * workspace; each caller checks who may tick the task first.
 */
export async function flipTask(id) {
  const [task] = await sql(
    `SELECT t.*, (b.id IS NOT NULL AND b.done_at IS NULL) AS is_blocked, b.title AS blocker_title
     FROM tasks t LEFT JOIN tasks b ON b.id = t.blocked_by
     WHERE t.id = $1`,
    [id]
  )
  if (!task) return { error: 'This task no longer exists.' }

  if (task.done_at) {
    await sql('UPDATE tasks SET done_at = NULL WHERE id = $1', [id])
    return { ok: true }
  }

  if (task.is_blocked) return { error: `Waiting on “${task.blocker_title}”. Finish that first.` }
  await tx(async (t) => {
    await t.query(`UPDATE tasks SET done_at = now(), recurrence = 'none' WHERE id = $1`, [id])
    if (task.recurrence !== 'none') {
      // A daily task ticked off late comes back tomorrow, not on a day already gone.
      const today = todayIST()
      const from = task.recurrence === 'daily' && task.due_date < today ? today : task.due_date
      await t.query(
        `INSERT INTO tasks (project_id, title, notes, assignee_id, created_by, priority, due_date, approval, recurrence, due_time, for_both, meet_link, is_meeting)
         VALUES ($1, $2, $3, $4, $5, $6, ($7::date + $8::interval)::date, $9, $10, $11, $12, $13, $14)`,
        [
          task.project_id,
          task.title,
          task.notes,
          task.assignee_id,
          task.created_by,
          task.priority,
          from,
          INTERVAL[task.recurrence],
          task.approval === 'not_required' ? 'not_required' : 'awaiting',
          task.recurrence,
          task.due_time,
          task.for_both,
          task.meet_link,
          task.is_meeting,
        ]
      )
    }
  })
  return { ok: true }
}
