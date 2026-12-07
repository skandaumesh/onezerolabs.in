'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { logChange } from '@/lib/audit'
import { requireMember } from '@/lib/auth'
import { MAX_AVATAR_BYTES } from '@/lib/avatar.mjs'
import { PRIORITIES } from '@/lib/constants.mjs'
import { sql, tx } from '@/lib/db.mjs'
import { isJpeg } from '@/lib/events.mjs'
import { day, oneOf, text, time, uuid } from '@/lib/forms'
import { countsByTaps, goalState, GOAL_PERIODS, periodStart } from '@/lib/goals.mjs'
import { parseAmount } from '@/lib/money.mjs'
import { taskChanged, tasksMoved } from '@/lib/notify'
import { getMemberTask, getMyGoalInPeriod } from '@/lib/queries'
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from '@/lib/session.mjs'
import { storeDocument } from '@/lib/store-document'
import { flipTask } from '@/lib/task-tick'

// The team workspace at /team. Every action checks the person may touch what
// it changes: tasks given to them or by them, their own goals, their own
// documents and their projects. A founders' task "for both" is never theirs.

const TIME_NEEDS_DATE = 'Choose a date to go with that time.'
const NOTICE_FIELDS = `id, title, assignee_id, for_both, due_date, to_char(due_time, 'HH24:MI') AS due_time, meet_link, is_meeting`

/** Someone active on the team, founder or employee: who a task can be given to. */
const findPerson = async (id) => (id ? ((await sql('SELECT id FROM users WHERE id = $1 AND active', [id]))[0] ?? null) : null)

/** A project this person works on, or null. */
const myProject = async (id, userId) =>
  id ? ((await sql('SELECT project_id AS id FROM project_members WHERE project_id = $1 AND user_id = $2', [id, userId]))[0] ?? null) : null

/** A task this person may tick or change: given to them, or given by them. */
const ownTask = async (id, userId) =>
  id
    ? ((await sql(`SELECT id, created_by, assignee_id FROM tasks WHERE id = $1 AND NOT for_both AND (assignee_id = $2 OR created_by = $2)`, [id, userId]))[0] ?? null)
    : null

/** Reads the task form: who it is for, its project, and when it is due. */
const readTask = async (form, user) => {
  const title = text(form, 'title')
  const dueDate = day(form, 'due_date')
  const dueTime = time(form, 'due_time')
  if (!title) return { error: 'Enter what needs doing.' }
  if (dueTime && !dueDate) return { error: TIME_NEEDS_DATE }
  const assignee = await findPerson(uuid(form, 'assignee_id') ?? user.id)
  if (!assignee) return { error: 'Choose someone on the team.' }
  const projectId = uuid(form, 'project_id')
  if (projectId && !(await myProject(projectId, user.id))) return { error: 'You can only add tasks to projects you work on.' }
  return { title, notes: text(form, 'notes'), assigneeId: assignee.id, projectId, dueDate, dueTime, priority: oneOf(form, 'priority', PRIORITIES, 'medium') }
}

export async function addMyTask(_prev, form) {
  const user = await requireMember()
  const t = await readTask(form, user)
  if (t.error) return t
  const [task] = await sql(
    `INSERT INTO tasks (project_id, title, notes, assignee_id, created_by, priority, due_date, due_time)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${NOTICE_FIELDS}`,
    [t.projectId, t.title, t.notes, t.assigneeId, user.id, t.priority, t.dueDate, t.dueTime]
  )
  await taskChanged(user, task)
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Only whoever gave a task can change it. Someone given a task by a founder ticks it off and comments. */
export async function updateMyTask(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'id')
  const [before] = id ? await sql(`SELECT ${NOTICE_FIELDS} FROM tasks WHERE id = $1 AND created_by = $2 AND NOT for_both`, [id, user.id]) : []
  if (!before) return { error: 'Only the person who gave this task can change it.' }
  const t = await readTask(form, user)
  if (t.error) return t
  const [task] = await sql(
    `UPDATE tasks SET title = $2, notes = $3, assignee_id = $4, project_id = $5, priority = $6, due_date = $7, due_time = $8
     WHERE id = $1 RETURNING ${NOTICE_FIELDS}`,
    [id, t.title, t.notes, t.assigneeId, t.projectId, t.priority, t.dueDate, t.dueTime]
  )
  await taskChanged(user, task, before)
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function toggleMyTask(_prev, form) {
  const user = await requireMember()
  const task = await ownTask(uuid(form, 'id'), user.id)
  if (!task) return { error: 'Only the person a task is for, or who gave it, can tick it off.' }
  const result = await flipTask(task.id)
  if (result.error) return result
  await tasksMoved()
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function deleteMyTask(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'id')
  const [task] = id ? await sql('DELETE FROM tasks WHERE id = $1 AND created_by = $2 AND NOT for_both RETURNING id', [id, user.id]) : []
  if (!task) return { error: 'Only the person who gave this task can delete it.' }
  await sql('DELETE FROM notifications WHERE url IN ($1, $2)', [`/tasks/${id}`, `/team/tasks/${id}`])
  await tasksMoved()
  revalidatePath('/', 'layout')
  redirect('/team/tasks')
}

/** Anyone who can see a task can comment on it. */
export async function addMyComment(_prev, form) {
  const user = await requireMember()
  const taskId = uuid(form, 'task_id')
  const body = text(form, 'body')
  if (!taskId || !(await getMemberTask(taskId, user.id))) return { error: 'This task is not one of yours.' }
  if (!body) return { error: 'Write the comment first.' }
  await sql('INSERT INTO task_comments (task_id, author_id, body) VALUES ($1, $2, $3)', [taskId, user.id, body])
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function addMySubtask(_prev, form) {
  const user = await requireMember()
  const task = await ownTask(uuid(form, 'task_id'), user.id)
  const title = text(form, 'title')
  if (!task) return { error: 'This task is not one of yours.' }
  if (!title) return { error: 'Enter the step.' }
  await sql('INSERT INTO subtasks (task_id, title) VALUES ($1, $2)', [task.id, title])
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** A step of a task given to them or by them. */
const ownSubtask = async (id, userId) =>
  id
    ? ((
        await sql(
          `SELECT s.id FROM subtasks s JOIN tasks t ON t.id = s.task_id
           WHERE s.id = $1 AND NOT t.for_both AND (t.assignee_id = $2 OR t.created_by = $2)`,
          [id, userId]
        )
      )[0] ?? null)
    : null

export async function toggleMySubtask(_prev, form) {
  const user = await requireMember()
  const step = await ownSubtask(uuid(form, 'id'), user.id)
  if (!step) return { error: 'This step is not part of your tasks.' }
  await sql('UPDATE subtasks SET done = NOT done WHERE id = $1', [step.id])
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function deleteMySubtask(_prev, form) {
  const user = await requireMember()
  const step = await ownSubtask(uuid(form, 'id'), user.id)
  if (!step) return { error: 'This step is not part of your tasks.' }
  await sql('DELETE FROM subtasks WHERE id = $1', [step.id])
  revalidatePath('/', 'layout')
  return { ok: true }
}

// --- goals --------------------------------------------------------------------

const readTarget = (form) => {
  const typed = text(form, 'target')
  if (!typed) return { target: null }
  const target = parseAmount(typed)
  if (target === null || target <= 0) return { error: 'Enter the target as a number, such as 20, or leave it empty.' }
  return { target }
}

/** A goal of their own. Goals the founders set for them are added from the OS. */
export async function createMyGoal(_prev, form) {
  const user = await requireMember()
  const title = text(form, 'title')
  const period = oneOf(form, 'period', GOAL_PERIODS, 'day')
  const on = day(form, 'on')
  if (!title) return { error: 'Say what the goal is.' }
  if (!on) return { error: 'This goal needs a date to start from.' }
  const { target, error } = readTarget(form)
  if (error) return { error }
  await sql(
    `INSERT INTO goals (title, period, starts_on, repeats, owner_id, target, unit, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $5)`,
    [title, period, periodStart(period, on), form.get('repeats') === 'on', user.id, target, target ? text(form, 'unit') : null]
  )
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** One tap on their own goal: + or − towards a small target, or a tick. */
export async function stepMyGoal(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'id')
  const period = oneOf(form, 'period', GOAL_PERIODS, null)
  const start = day(form, 'period_start')
  const goal = id && period && start ? await getMyGoalInPeriod(id, period, periodStart(period, start), user.id) : null
  if (!goal) return { error: 'This goal is not one of yours for this period.' }

  const at = periodStart(period, start)
  let value = 0
  let done = !goal.done
  if (goal.target) {
    if (!countsByTaps(goal.target)) return { error: 'Ask a founder to update this goal’s progress.' }
    value = Math.max(0, goal.value + (text(form, 'step') === 'down' ? -1 : 1))
    done = undefined
  }
  const state = goalState({ target: goal.target, value, done })
  await sql(
    `INSERT INTO goal_progress (goal_id, period_start, value, done, updated_by) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (goal_id, period_start) DO UPDATE SET value = $3, done = $4, updated_by = $5, updated_at = now()`,
    [goal.id, at, value, state.done, user.id]
  )
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** Only a goal they set themselves. One a founder set stays until the founder removes it. */
export async function removeMyGoal(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'id')
  const [goal] = id ? await sql('SELECT id, period, starts_on, repeats FROM goals WHERE id = $1 AND owner_id = $2 AND created_by = $2', [id, user.id]) : []
  if (!goal) return { error: 'Only goals you set yourself can be removed here.' }
  const start = day(form, 'period_start')
  const from = start ? periodStart(goal.period, start) : goal.starts_on
  if (goal.repeats && from > goal.starts_on) {
    await sql('UPDATE goals SET stopped_on = $2 WHERE id = $1', [id, from])
    await sql('DELETE FROM goal_progress WHERE goal_id = $1 AND period_start >= $2', [id, from])
  } else {
    await sql('DELETE FROM goals WHERE id = $1', [id])
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

// --- documents ----------------------------------------------------------------

/** Into their own documents, or a project they work on. */
export async function uploadMyDocument(_prev, form) {
  const user = await requireMember()
  const where = text(form, 'where')
  let home = { personId: user.id }
  if (where && where !== 'mine') {
    const project = await myProject(uuid(form, 'where'), user.id)
    if (!project) return { error: 'You can only add documents to projects you work on.' }
    home = { projectId: project.id }
  }
  const result = await storeDocument(user, form.get('file'), home)
  if (!result.error) revalidatePath('/', 'layout')
  return result
}

/** Only a file they uploaded themselves, still in their documents or one of their projects. */
export async function deleteMyDocument(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'id')
  const deleted = await tx(async (t) => {
    const [doc] = await t.query(
      `SELECT name, person_id, project_id, size FROM documents
       WHERE id = $1 AND uploaded_by = $2
         AND (person_id = $2 OR project_id IN (SELECT project_id FROM project_members WHERE user_id = $2)) FOR UPDATE`,
      [id, user.id]
    )
    if (!doc) return false
    await t.query('DELETE FROM documents WHERE id = $1', [id])
    await logChange(t, user, { action: 'delete', entity: 'document', entityId: id, summary: `Deleted ${doc.name}`, before: doc })
    return doc
  })
  if (!deleted) return { error: 'Only files you uploaded can be deleted.' }
  revalidatePath('/', 'layout')
  // Back to where the file was, as from a folder in Documents.
  redirect(deleted.project_id ? `/team/projects/${deleted.project_id}` : '/team/files')
}

// --- notifications and profile ------------------------------------------------

export async function markMyNotificationsRead() {
  const user = await requireMember()
  await sql('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [user.id])
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function updateMyName(_prev, form) {
  const user = await requireMember()
  const name = text(form, 'name')
  if (!name) return { error: 'Enter your name.' }
  await sql('UPDATE users SET name = $2 WHERE id = $1', [user.id, name])
  revalidatePath('/', 'layout')
  return { ok: true }
}

const MAX_FAILURES = 5
const WINDOW_MINUTES = 15

/** Needs the current password too, so someone at an unlocked phone cannot take over the account. */
export async function changeMyPassword(_prev, form) {
  const user = await requireMember()
  const current = form.get('current')
  const next = form.get('next')
  const again = form.get('again')
  if (typeof current !== 'string' || typeof next !== 'string' || !current || !next) return { error: 'Fill in your current and new password.' }

  const [{ failures }] = await sql(
    `SELECT count(*)::int AS failures FROM login_attempts WHERE email = $1 AND attempted_at > now() - make_interval(mins => $2)`,
    [user.email, WINDOW_MINUTES]
  )
  if (failures >= MAX_FAILURES) return { error: `Too many failed attempts. Try again in ${WINDOW_MINUTES} minutes.` }

  const [row] = await sql('SELECT password_hash FROM users WHERE id = $1', [user.id])
  if (!row?.password_hash || !verifyPassword(current, row.password_hash)) {
    await sql('INSERT INTO login_attempts (email) VALUES ($1)', [user.email])
    return { error: 'Your current password is not right.' }
  }
  if (next.length < MIN_PASSWORD_LENGTH) return { error: `Your new password needs at least ${MIN_PASSWORD_LENGTH} characters.` }
  if (next !== again) return { error: 'The two new passwords do not match.' }

  await sql('UPDATE users SET password_hash = $2 WHERE id = $1', [user.id, hashPassword(next)])
  await sql('DELETE FROM login_attempts WHERE email = $1', [user.email])
  return { ok: true }
}

export async function setMyPhoto(_prev, form) {
  const user = await requireMember()
  const file = form.get('photo')
  const bytes = file && typeof file === 'object' && 'arrayBuffer' in file ? Buffer.from(await file.arrayBuffer()) : null
  if (!bytes || !isJpeg(bytes)) return { error: 'That photo could not be read. Try another one.' }
  if (bytes.length > MAX_AVATAR_BYTES) return { error: 'That photo is too large.' }
  await sql('UPDATE users SET avatar = $2, avatar_updated_at = now() WHERE id = $1', [user.id, bytes])
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function removeMyPhoto() {
  const user = await requireMember()
  await sql('UPDATE users SET avatar = NULL, avatar_updated_at = NULL WHERE id = $1', [user.id])
  revalidatePath('/', 'layout')
  return { ok: true }
}
