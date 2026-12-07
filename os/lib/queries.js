import 'server-only'

import { sql } from '@/lib/db.mjs'
import { avatarVersion } from '@/lib/avatar.mjs'
import { addDays, todayIST } from '@/lib/dates.mjs'

/**
 * The founders. Everything that means "both of us" (Bank, Content, events, a task
 * or goal for both) is built from this list, so employees never appear in it.
 */
export const listUsers = () => sql(`SELECT u.id, u.name, ${avatarVersion()} AS avatar_v FROM users u WHERE u.role = 'founder' ORDER BY u.name`)

/** Everyone active, founders first: who a task or goal can be given to. */
export const listTeam = () =>
  sql(`SELECT u.id, u.name, u.role, u.job_title, ${avatarVersion()} AS avatar_v FROM users u WHERE u.active ORDER BY u.role = 'employee', u.name`)

// --- tasks -------------------------------------------------------------------

const TASK_SELECT = `
  SELECT t.id, t.title, t.notes, t.priority, t.due_date, to_char(t.due_time, 'HH24:MI') AS due_time, t.done_at, t.approval, t.recurrence,
         t.project_id, t.blocked_by, t.assignee_id, t.for_both, t.meet_link, t.is_meeting, t.created_by,
         CASE WHEN t.for_both THEN 'Both' ELSE u.name END AS assignee_name, cr.name AS created_by_name,
         p.name AS project_name,
         c.id AS company_id, c.name AS company_name,
         b.title AS blocker_title,
         (b.id IS NOT NULL AND b.done_at IS NULL) AS is_blocked,
         (SELECT count(*)::int FROM subtasks s WHERE s.task_id = t.id) AS subtask_count,
         (SELECT count(*)::int FROM subtasks s WHERE s.task_id = t.id AND s.done) AS subtask_done
  FROM tasks t
  LEFT JOIN users u ON u.id = t.assignee_id
  LEFT JOIN users cr ON cr.id = t.created_by
  LEFT JOIN projects p ON p.id = t.project_id
  LEFT JOIN companies c ON c.id = p.company_id
  LEFT JOIN tasks b ON b.id = t.blocked_by`

const TASK_ORDER = `
  ORDER BY t.due_date NULLS LAST, t.due_time NULLS LAST,
           array_position(ARRAY['critical', 'high', 'medium', 'low'], t.priority),
           t.created_at`

/**
 * Whose tasks: one person's, which includes those for both; only those for both
 * (`bothOnly`); or everyone's.
 */
const WHOSE = `(CASE WHEN $2::boolean THEN t.for_both ELSE ($1::uuid IS NULL OR t.assignee_id = $1::uuid OR t.for_both) END)`

/** Open tasks. Grouping by date happens on the page. */
export const listOpenTasks = (assigneeId = null, bothOnly = false) =>
  sql(`${TASK_SELECT} WHERE t.done_at IS NULL AND ${WHOSE} ${TASK_ORDER}`, [assigneeId, bothOnly])

export const listDoneTasks = (assigneeId = null, bothOnly = false) =>
  sql(`${TASK_SELECT} WHERE t.done_at IS NOT NULL AND ${WHOSE} ORDER BY t.done_at DESC LIMIT 100`, [assigneeId, bothOnly])

export const listProjectTasks = (projectId) =>
  sql(
    `${TASK_SELECT}
     WHERE t.project_id = $1
     ORDER BY t.done_at IS NOT NULL, t.created_at`,
    [projectId]
  )

export const getTask = async (id) => (await sql(`${TASK_SELECT} WHERE t.id = $1`, [id]))[0] || null

export const listSubtasks = (taskId) =>
  sql('SELECT id, title, done FROM subtasks WHERE task_id = $1 ORDER BY created_at', [taskId])

export const listComments = (taskId) =>
  sql(
    `SELECT tc.id, tc.body, tc.created_at, u.name AS author_name
     FROM task_comments tc LEFT JOIN users u ON u.id = tc.author_id
     WHERE tc.task_id = $1 ORDER BY tc.created_at`,
    [taskId]
  )

/** Open tasks in the same project that this task could wait on. */
export const listBlockerOptions = (projectId, taskId) =>
  sql(
    `SELECT id, title FROM tasks
     WHERE project_id = $1 AND id <> $2 AND done_at IS NULL
     ORDER BY created_at`,
    [projectId, taskId]
  )

// --- projects ----------------------------------------------------------------

const PROJECT_SELECT = `
  SELECT p.id, p.name, p.description, p.status, p.due_date, p.owner_id, p.company_id,
         c.name AS company_name, u.name AS owner_name,
         (SELECT count(*)::int FROM tasks t WHERE t.project_id = p.id) AS total_tasks,
         (SELECT count(*)::int FROM tasks t WHERE t.project_id = p.id AND t.done_at IS NOT NULL) AS done_tasks
  FROM projects p
  JOIN companies c ON c.id = p.company_id
  LEFT JOIN users u ON u.id = p.owner_id`

export const listProjects = () =>
  sql(`${PROJECT_SELECT}
       ORDER BY p.status = 'done', p.status = 'on_hold', p.due_date NULLS LAST, p.created_at DESC`)

export const listCompanyProjects = (companyId) =>
  sql(`${PROJECT_SELECT} WHERE p.company_id = $1 ORDER BY p.status = 'done', p.created_at DESC`, [companyId])

export const getProject = async (id) => (await sql(`${PROJECT_SELECT} WHERE p.id = $1`, [id]))[0] || null

export const listProjectOptions = () =>
  sql(
    `SELECT p.id, p.name, c.name AS company_name
     FROM projects p JOIN companies c ON c.id = p.company_id
     WHERE p.status <> 'done'
     ORDER BY c.name, p.name`
  )

// --- clients and leads -------------------------------------------------------

const COMPANY_SELECT = `
  SELECT c.id, c.name, c.sector, c.website, c.address, c.services, c.stage, c.source, c.lost_reason,
         c.next_follow_up, c.owner_id, u.name AS owner_name,
         (SELECT ct.name FROM contacts ct WHERE ct.company_id = c.id ORDER BY ct.created_at LIMIT 1) AS contact_name,
         (SELECT count(*)::int FROM projects p WHERE p.company_id = c.id AND p.status <> 'done') AS active_projects
  FROM companies c
  LEFT JOIN users u ON u.id = c.owner_id`

export const listCompanies = () => sql(`${COMPANY_SELECT} ORDER BY c.next_follow_up NULLS LAST, c.name`)

export const getCompany = async (id) => (await sql(`${COMPANY_SELECT} WHERE c.id = $1`, [id]))[0] || null

export const listCompanyOptions = () =>
  sql(`SELECT id, name FROM companies WHERE stage <> 'lost' ORDER BY name`)

export const listContacts = (companyId) =>
  sql('SELECT id, name, role, email, phone FROM contacts WHERE company_id = $1 ORDER BY created_at', [companyId])

export const listNotes = (companyId) =>
  sql(
    `SELECT n.id, n.kind, n.body, n.created_at, u.name AS author_name
     FROM notes n LEFT JOIN users u ON u.id = n.author_id
     WHERE n.company_id = $1 ORDER BY n.created_at DESC`,
    [companyId]
  )

// --- revenue -----------------------------------------------------------------

const INCOME_SELECT = `
  SELECT i.id, i.company_id, i.kind, i.description,
         i.amount::float8 AS amount, i.received::float8 AS received,
         c.name AS company_name
  FROM income i JOIN companies c ON c.id = i.company_id`

export const listIncome = () => sql(`${INCOME_SELECT} ORDER BY i.amount DESC, c.name`)

export const listCompanyIncome = (companyId) =>
  sql(`${INCOME_SELECT} WHERE i.company_id = $1 ORDER BY i.amount DESC`, [companyId])

// --- invoices ----------------------------------------------------------------

export const getSettings = async () => (await sql('SELECT * FROM company_settings WHERE id'))[0]

const INVOICE_SELECT = `
  SELECT i.id, i.number, i.company_id, i.income_id, i.status, i.issue_date, i.due_date,
         i.bill_to_name, i.bill_to_address, i.bill_to_state, i.bill_to_gstin,
         i.gst_rate::float8 AS gst_rate, i.notes, i.seller,
         c.name AS company_name,
         COALESCE((SELECT sum(round(it.quantity * it.rate, 2)) FROM invoice_items it WHERE it.invoice_id = i.id), 0)::float8 AS subtotal,
         COALESCE((SELECT sum(p.amount) FROM invoice_payments p WHERE p.invoice_id = i.id), 0)::float8 AS paid
  FROM invoices i JOIN companies c ON c.id = i.company_id`

export const listInvoices = () =>
  sql(`${INVOICE_SELECT} ORDER BY i.status = 'draft' DESC, i.issue_date DESC, i.created_at DESC`)

export const getInvoice = async (id) => (await sql(`${INVOICE_SELECT} WHERE i.id = $1`, [id]))[0] || null

export const listInvoiceItems = (invoiceId) =>
  sql(
    `SELECT id, description, quantity::float8 AS quantity, rate::float8 AS rate
     FROM invoice_items WHERE invoice_id = $1 ORDER BY position`,
    [invoiceId]
  )

export const listInvoicePayments = (invoiceId) =>
  sql(
    `SELECT id, amount::float8 AS amount, paid_on, method, reference
     FROM invoice_payments WHERE invoice_id = $1 ORDER BY paid_on, created_at`,
    [invoiceId]
  )

export const listHistory = (entity, entityId) =>
  sql(
    `SELECT id, summary, user_name, at FROM audit_log
     WHERE entity = $1 AND entity_id = $2 ORDER BY at DESC, id DESC`,
    [entity, entityId]
  )

export const listClientsForInvoice = () =>
  sql(`SELECT id, name, address FROM companies WHERE stage <> 'lost' ORDER BY name`)

// --- overview ----------------------------------------------------------------

export const getOverview = async (userId, today) => {
  const horizon = addDays(today, 7)

  const [counts, attention, deadlines, followUps, approvals] = await Promise.all([
    sql(
      `SELECT
         (SELECT count(*)::int FROM projects WHERE status NOT IN ('done', 'on_hold')) AS active_projects,
         (SELECT count(*)::int FROM tasks WHERE done_at IS NULL AND due_date < $1) AS overdue_tasks,
         (SELECT count(*)::int FROM tasks WHERE done_at IS NULL AND due_date BETWEEN $1 AND $2)
           + (SELECT count(*)::int FROM projects WHERE status NOT IN ('done', 'on_hold') AND due_date BETWEEN $1 AND $2)
           AS upcoming_deadlines,
         (SELECT count(*)::int FROM companies WHERE stage <> 'lost' AND next_follow_up <= $1) AS follow_ups_due`,
      [today, horizon]
    ),
    // Overdue and due today, the signed-in founder's own first, counting those for both.
    sql(
      `${TASK_SELECT}
       WHERE t.done_at IS NULL AND t.due_date <= $1
       ORDER BY (t.for_both OR t.assignee_id IS NOT DISTINCT FROM $2::uuid) DESC, t.due_date, t.due_time NULLS LAST,
                array_position(ARRAY['critical', 'high', 'medium', 'low'], t.priority)`,
      [today, userId]
    ),
    // After today, because today's tasks are already in the list above.
    sql(
      `SELECT * FROM (
         SELECT 'task' AS type, t.id, t.title, t.due_date, to_char(t.due_time, 'HH24:MI') AS due_time, c.name AS company_name,
                CASE WHEN t.for_both THEN 'Both' ELSE u.name END AS person
         FROM tasks t
         LEFT JOIN projects p ON p.id = t.project_id
         LEFT JOIN companies c ON c.id = p.company_id
         LEFT JOIN users u ON u.id = t.assignee_id
         WHERE t.done_at IS NULL AND t.due_date > $1 AND t.due_date <= $2
         UNION ALL
         SELECT 'project', p.id, p.name, p.due_date, NULL, c.name, u.name
         FROM projects p
         JOIN companies c ON c.id = p.company_id
         LEFT JOIN users u ON u.id = p.owner_id
         WHERE p.status NOT IN ('done', 'on_hold') AND p.due_date BETWEEN $1 AND $2
       ) d ORDER BY due_date, due_time NULLS LAST, type`,
      [today, horizon]
    ),
    sql(
      `${COMPANY_SELECT}
       WHERE c.stage <> 'lost' AND c.next_follow_up <= $1
       ORDER BY c.next_follow_up`,
      [today]
    ),
    sql(
      `${TASK_SELECT}
       WHERE t.done_at IS NULL AND t.approval IN ('awaiting', 'changes_requested')
       ${TASK_ORDER}`
    ),
  ])

  return { ...counts[0], attention, deadlines, followUps, approvals }
}

// --- documents ---------------------------------------------------------------

const DOCUMENT_SELECT = `
  SELECT d.id, d.name, d.mime, d.size, d.created_at, d.folder_id, d.company_id, d.person_id, d.project_id, d.uploaded_by,
         f.name AS folder_name, c.name AS company_name, u.name AS uploaded_by_name,
         pj.name AS project_name, pe.name AS person_name
  FROM documents d
  LEFT JOIN folders f ON f.id = d.folder_id
  LEFT JOIN companies c ON c.id = d.company_id
  LEFT JOIN users u ON u.id = d.uploaded_by
  LEFT JOIN projects pj ON pj.id = d.project_id
  LEFT JOIN users pe ON pe.id = d.person_id`

export const getFolder = async (id) =>
  (await sql('SELECT id, name, parent_id FROM folders WHERE id = $1', [id]))[0] || null

/** The folders from the top down to this one, for the way back. */
export const getFolderPath = (id) =>
  sql(
    `WITH RECURSIVE up AS (
       SELECT id, name, parent_id, 0 AS depth FROM folders WHERE id = $1
       UNION ALL
       SELECT f.id, f.name, f.parent_id, up.depth + 1 FROM folders f JOIN up ON f.id = up.parent_id WHERE up.depth < 32
     )
     SELECT id, name FROM up ORDER BY depth DESC`,
    [id]
  )

/** The folders inside one folder, or at the top level when `parentId` is null. */
export const listFolders = (parentId) =>
  sql(
    `SELECT f.id, f.name,
            (SELECT count(*)::int FROM folders s WHERE s.parent_id = f.id)
              + (SELECT count(*)::int FROM documents d WHERE d.folder_id = f.id) AS items
     FROM folders f
     WHERE f.parent_id IS NOT DISTINCT FROM $1::uuid
     ORDER BY lower(f.name)`,
    [parentId]
  )

export const listDocuments = (folderId) =>
  sql(
    // A person's or a project's documents live on that person's or project's page, not at the top of Documents.
    `${DOCUMENT_SELECT} WHERE d.folder_id IS NOT DISTINCT FROM $1::uuid AND d.person_id IS NULL AND d.project_id IS NULL ORDER BY lower(d.name)`,
    [folderId]
  )

export const listCompanyDocuments = (companyId) =>
  sql(`${DOCUMENT_SELECT} WHERE d.company_id = $1 ORDER BY lower(d.name)`, [companyId])

/** Files whose name, client or folder contains the words. */
export const searchDocuments = (pattern) =>
  sql(
    `${DOCUMENT_SELECT}
     WHERE d.name ILIKE $1 OR c.name ILIKE $1 OR f.name ILIKE $1
     ORDER BY lower(d.name) LIMIT 100`,
    [pattern]
  )

export const getDocument = async (id) => (await sql(`${DOCUMENT_SELECT} WHERE d.id = $1`, [id]))[0] || null

/** The bytes too. Only the download route needs them. */
export const getDocumentFile = async (id) =>
  (
    await sql(
      `SELECT d.name, d.mime, f.data FROM documents d JOIN document_files f ON f.document_id = d.id WHERE d.id = $1`,
      [id]
    )
  )[0] || null

export const getDocumentStats = async () =>
  (await sql('SELECT count(*)::int AS files, COALESCE(sum(size), 0)::float8 AS bytes FROM documents'))[0]

/** Every folder as "Agreements / Clients", in tree order, for choosing where a file goes. */
export const listFolderOptions = () =>
  sql(
    `WITH RECURSIVE tree AS (
       SELECT id, name::text AS path, lower(name)::text AS sort, 0 AS depth FROM folders WHERE parent_id IS NULL
       UNION ALL
       SELECT f.id, tree.path || ' / ' || f.name, tree.sort || chr(1) || lower(f.name), tree.depth + 1
       FROM folders f JOIN tree ON f.parent_id = tree.id
       WHERE tree.depth < 32
     )
     SELECT id, path FROM tree ORDER BY sort COLLATE "C"`
  )

// --- bank --------------------------------------------------------------------

export const listEarnings = () =>
  sql(
    `SELECT e.id, e.user_id, u.name AS user_name, e.amount::float8 AS amount, e.rate::float8 AS rate,
            e.share::float8 AS share, e.received_on, e.paid_on, e.note,
            e.company_id, c.name AS company_name, a.name AS added_by, e.created_at
     FROM earnings e
     JOIN users u ON u.id = e.user_id
     LEFT JOIN companies c ON c.id = e.company_id
     LEFT JOIN users a ON a.id = e.created_by
     ORDER BY e.received_on DESC, e.created_at DESC`
  )

export const listBankEntries = () =>
  sql(
    `SELECT b.id, b.direction, b.amount::float8 AS amount, b.entry_date, b.description, b.category,
            b.agreed_by_both, b.owner_kind, o.name AS owner_name, u.name AS added_by, b.created_at
     FROM bank_entries b
     LEFT JOIN users u ON u.id = b.created_by
     LEFT JOIN users o ON o.id = b.owner_id
     ORDER BY b.entry_date DESC, b.created_at DESC`
  )

// --- goals -------------------------------------------------------------------

const GOAL_SELECT = `
  SELECT g.id, g.title, g.period, g.starts_on, g.repeats, g.stopped_on, g.owner_id, g.for_both, g.created_by,
         g.target::float8 AS target, g.unit,
         CASE WHEN g.for_both THEN 'Both' ELSE u.name END AS owner_name,
         COALESCE(p.value, 0)::float8 AS value, COALESCE(p.done, false) AS done
  FROM goals g
  LEFT JOIN users u ON u.id = g.owner_id
  LEFT JOIN goal_progress p ON p.goal_id = g.id AND p.period_start = $2::date`

/** A one-off goal shows only in its own period; a repeating one in every period from its start until it is stopped. */
const GOAL_IN_PERIOD = `
  g.period = $1 AND CASE WHEN g.repeats
    THEN g.starts_on <= $2::date AND (g.stopped_on IS NULL OR g.stopped_on > $2::date)
    ELSE g.starts_on = $2::date END`

/** The goals for one period, such as the week starting 9 Nov, with that period's progress. */
export const listGoals = (period, start) =>
  sql(`${GOAL_SELECT} WHERE ${GOAL_IN_PERIOD} ORDER BY g.for_both DESC, u.name NULLS LAST, g.created_at`, [period, start])

/** One goal as it stands in one period, or null if it does not belong to that period. */
export const getGoalInPeriod = async (id, period, start) =>
  (await sql(`${GOAL_SELECT} WHERE g.id = $3 AND ${GOAL_IN_PERIOD}`, [period, start, id]))[0] || null

// --- events ------------------------------------------------------------------

/** The photos of each event, oldest first, as JSON: id, width and height. */
const EVENT_PHOTOS = `COALESCE((SELECT json_agg(json_build_object('id', p.id, 'width', p.width, 'height', p.height) ORDER BY p.created_at)
                           FROM event_photos p WHERE p.event_id = e.id), '[]'::json) AS photos`

/** Events as a feed, newest first, each with its photos and who added it. */
export const listEvents = () =>
  sql(
    `SELECT e.id, e.title, e.happened_on, to_char(e.start_time, 'HH24:MI') AS start_time, e.place, e.description,
            u.id AS added_by_id, u.name AS added_by, ${avatarVersion()} AS added_by_avatar_v, ${EVENT_PHOTOS}
     FROM events e LEFT JOIN users u ON u.id = e.created_by
     ORDER BY e.happened_on DESC, e.created_at DESC`
  )

export const getEvent = async (id) =>
  (
    await sql(
      `SELECT e.id, e.title, e.happened_on, to_char(e.start_time, 'HH24:MI') AS start_time, e.place, e.description,
              u.id AS added_by_id, u.name AS added_by, ${avatarVersion()} AS added_by_avatar_v, ${EVENT_PHOTOS}
       FROM events e LEFT JOIN users u ON u.id = e.created_by WHERE e.id = $1`,
      [id]
    )
  )[0] || null

/** The bytes of one photo, full size or the small copy. */
export const getEventPhoto = async (id, small) =>
  (await sql(`SELECT ${small ? 'thumb' : 'data'} AS data FROM event_photos WHERE id = $1`, [id]))[0] || null

// --- notifications -----------------------------------------------------------

export const listNotifications = (userId) =>
  sql(
    `SELECT n.id, n.kind, n.title, n.body, n.url, n.created_at, n.read_at
     FROM notifications n WHERE n.user_id = $1 ORDER BY n.created_at DESC LIMIT 100`,
    [userId]
  )

export const countUnread = async (userId) =>
  (await sql('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [userId]))[0].n

/** Unread notices since a moment, oldest first, for the phone to show any it has not shown yet. */
export const listUnreadSince = (userId, since) =>
  sql(
    `SELECT id, title, body, url, created_at FROM notifications
     WHERE user_id = $1 AND read_at IS NULL AND created_at > $2
     ORDER BY created_at LIMIT 20`,
    [userId, since]
  )

/** Open tasks due within the next `days` days, with what a reminder needs to say. */
export const listTasksToRemind = (days) =>
  sql(
    `SELECT t.id, t.title, t.due_date, to_char(t.due_time, 'HH24:MI') AS due_time, t.done_at, t.meet_link, t.is_meeting,
            t.assignee_id, t.for_both, t.created_by, p.name AS project_name, c.name AS company_name
     FROM tasks t
     LEFT JOIN projects p ON p.id = t.project_id
     LEFT JOIN companies c ON c.id = p.company_id
     WHERE t.done_at IS NULL AND t.due_date BETWEEN $1::date - 1 AND $1::date + $2::int`,
    [todayIST(), days]
  )

/** A founder's profile photo, or null. */
export const getAvatar = async (userId) => (await sql('SELECT avatar AS data FROM users WHERE id = $1 AND avatar IS NOT NULL', [userId]))[0] || null

/** Events from today up to `days` ahead, for reminders the day before. */
export const listEventsToRemind = (days) =>
  sql(
    `SELECT id, title, happened_on, to_char(start_time, 'HH24:MI') AS start_time, place
     FROM events WHERE happened_on BETWEEN $1::date AND $1::date + $2::int`,
    [todayIST(), days + 1]
  )

// --- schedules ---------------------------------------------------------------

const SCHEDULE_SELECT = `
  SELECT s.id, s.title, s.starts_on, to_char(s.start_time, 'HH24:MI') AS start_time, to_char(s.end_time, 'HH24:MI') AS end_time,
         s.place, s.meet_link, s.notes, s.repeats, s.repeat_until, s.owner_id, s.for_both, s.created_by, s.created_at,
         CASE WHEN s.for_both THEN 'Both' ELSE u.name END AS owner_name, cr.name AS created_by_name
  FROM schedules s
  LEFT JOIN users u ON u.id = s.owner_id
  LEFT JOIN users cr ON cr.id = s.created_by`

/**
 * Schedules that may fall between two days: one-off ones on a day in between,
 * and repeating ones that have started and not yet stopped. Which days each
 * repeating one falls on is worked out by occurrences() in lib/schedules.mjs.
 * Whose works as for tasks: one founder's (with those for both), both, or all.
 */
export const listSchedulesBetween = (from, to, ownerId = null, bothOnly = false) =>
  sql(
    `${SCHEDULE_SELECT}
     WHERE s.starts_on <= $2::date
       AND CASE WHEN s.repeats = 'none' THEN s.starts_on >= $1::date ELSE (s.repeat_until IS NULL OR s.repeat_until >= $1::date) END
       AND CASE WHEN $4::boolean THEN s.for_both ELSE ($3::uuid IS NULL OR s.owner_id = $3::uuid OR s.for_both) END
     ORDER BY s.starts_on, s.start_time NULLS FIRST, s.title`,
    [from, to, ownerId, bothOnly]
  )

export const getSchedule = async (id) => (await sql(`${SCHEDULE_SELECT} WHERE s.id = $1`, [id]))[0] || null

/** Tasks marked as meetings, dated between two days, finished or not: they are on the calendar too. */
export const listMeetingsBetween = (from, to, assigneeId = null, bothOnly = false) =>
  sql(`${TASK_SELECT} WHERE t.is_meeting AND t.due_date BETWEEN $3::date AND $4::date AND ${WHOSE} ${TASK_ORDER}`, [assigneeId, bothOnly, from, to])

// --- content calendar --------------------------------------------------------

const CONTENT_SELECT = `
  SELECT c.id, c.post_date, c.format, c.topic, c.theme, c.owner_id, c.for_both, c.caption, c.notes, c.link, c.done_at,
         CASE WHEN c.for_both THEN 'Both' ELSE u.name END AS owner_name,
         (SELECT count(*)::int FROM content_steps s WHERE s.post_id = c.id) AS step_count,
         (SELECT count(*)::int FROM content_steps s WHERE s.post_id = c.id AND s.done) AS steps_done
  FROM content_posts c
  LEFT JOIN users u ON u.id = c.owner_id`

/** Every planned post, oldest first, optionally one founder's (which includes those for both) or only shared ones. */
export const listContentPosts = (ownerId = null, bothOnly = false) =>
  sql(
    `${CONTENT_SELECT}
     WHERE CASE WHEN $2::boolean THEN c.for_both ELSE ($1::uuid IS NULL OR c.owner_id = $1::uuid OR c.for_both) END
     ORDER BY c.post_date, c.created_at`,
    [ownerId, bothOnly]
  )

export const getContentPost = async (id) => (await sql(`${CONTENT_SELECT} WHERE c.id = $1`, [id]))[0] || null

export const listContentSteps = (postId) =>
  sql('SELECT id, title, done FROM content_steps WHERE post_id = $1 ORDER BY position, title', [postId])

/** Posts not yet done from today on, for the 5 pm reminders. */
export const listContentToRemind = (days) =>
  sql(
    `SELECT id, post_date, format, topic, owner_id, for_both, done_at FROM content_posts
     WHERE done_at IS NULL AND post_date BETWEEN $1::date AND $1::date + $2::int`,
    [todayIST(), days]
  )

// --- team workspace ----------------------------------------------------------
//
// Everything an employee sees comes through these, and each one is scoped to
// them. A task or goal "for both" belongs to the founders and never shows here.

/** Everyone, for the founders' Team page, with how each person's work stands. */
export const listMembers = (today) =>
  sql(
    `SELECT u.id, u.name, u.email, u.role, u.job_title, u.active, (u.password_hash IS NOT NULL) AS joined, ${avatarVersion()} AS avatar_v,
            (SELECT count(*)::int FROM tasks t WHERE t.assignee_id = u.id AND t.done_at IS NULL) AS open_tasks,
            (SELECT count(*)::int FROM tasks t WHERE t.assignee_id = u.id AND t.done_at IS NULL AND t.due_date < $1) AS overdue_tasks
     FROM users u ORDER BY u.role, u.active DESC, u.name`,
    [today]
  )

export const getMember = async (id) =>
  (
    await sql(
      `SELECT u.id, u.name, u.email, u.role, u.job_title, u.active, (u.password_hash IS NOT NULL) AS joined, ${avatarVersion()} AS avatar_v
       FROM users u WHERE u.id = $1`,
      [id]
    )
  )[0] || null

/** The projects someone works on, by id, as a subquery on $1. */
const MY_PROJECTS = `(SELECT project_id FROM project_members WHERE user_id = $1::uuid)`

/** A task an employee may see: theirs, one they gave, or one in a project they work on. */
const MEMBER_TASK = `NOT t.for_both AND (t.assignee_id = $1::uuid OR t.created_by = $1::uuid OR t.project_id IN ${MY_PROJECTS})`

/**
 * An employee's task list: "mine" (given to them), "given" (ones they gave
 * someone else, still open) or "done" (either kind, finished).
 */
export const listMyTasks = (userId, view = 'mine') => {
  if (view === 'done') {
    return sql(
      `${TASK_SELECT} WHERE t.done_at IS NOT NULL AND NOT t.for_both AND (t.assignee_id = $1::uuid OR t.created_by = $1::uuid)
       ORDER BY t.done_at DESC LIMIT 100`,
      [userId]
    )
  }
  const whose = view === 'given' ? 't.created_by = $1::uuid AND t.assignee_id IS DISTINCT FROM $1::uuid' : 't.assignee_id = $1::uuid'
  return sql(`${TASK_SELECT} WHERE t.done_at IS NULL AND NOT t.for_both AND ${whose} ${TASK_ORDER}`, [userId])
}

export const getMemberTask = async (id, userId) => (await sql(`${TASK_SELECT} WHERE t.id = $2 AND ${MEMBER_TASK}`, [userId, id]))[0] || null

export const listMyProjects = (userId) =>
  sql(`${PROJECT_SELECT} WHERE p.id IN ${MY_PROJECTS} ORDER BY p.status = 'done', p.due_date NULLS LAST, p.created_at DESC`, [userId])

export const getMemberProject = async (id, userId) => (await sql(`${PROJECT_SELECT} WHERE p.id = $2 AND p.id IN ${MY_PROJECTS}`, [userId, id]))[0] || null

/** A project's tasks as its members see them: everything but the founders' tasks for both. */
export const listMemberProjectTasks = (projectId) =>
  sql(`${TASK_SELECT} WHERE t.project_id = $1 AND NOT t.for_both ORDER BY t.done_at IS NOT NULL, t.created_at`, [projectId])

export const listProjectMembers = (projectId) =>
  sql(
    `SELECT u.id, u.name, u.job_title, u.active, ${avatarVersion()} AS avatar_v
     FROM project_members m JOIN users u ON u.id = m.user_id WHERE m.project_id = $1 ORDER BY u.name`,
    [projectId]
  )

/** Open projects an employee can file a task or a document under. */
export const listMyProjectOptions = (userId) =>
  sql(
    `SELECT p.id, p.name, c.name AS company_name FROM projects p JOIN companies c ON c.id = p.company_id
     WHERE p.status <> 'done' AND p.id IN ${MY_PROJECTS} ORDER BY c.name, p.name`,
    [userId]
  )

/** One person's goals for one period: only goals that are theirs. */
export const listMyGoals = (userId, period, start) =>
  sql(`${GOAL_SELECT} WHERE ${GOAL_IN_PERIOD} AND g.owner_id = $3 ORDER BY g.created_at`, [period, start, userId])

export const getMyGoalInPeriod = async (id, period, start, userId) =>
  (await sql(`${GOAL_SELECT} WHERE g.id = $3 AND g.owner_id = $4 AND ${GOAL_IN_PERIOD}`, [period, start, id, userId]))[0] || null

/** A person's own documents: letters the founders gave them, and notes they keep. */
export const listPersonDocuments = (personId) => sql(`${DOCUMENT_SELECT} WHERE d.person_id = $1 ORDER BY d.created_at DESC`, [personId])

/** A project's documentation. */
export const listProjectDocuments = (projectId) => sql(`${DOCUMENT_SELECT} WHERE d.project_id = $1 ORDER BY d.created_at DESC`, [projectId])

/** A document an employee may open: their own, or one in a project they work on. */
const MEMBER_DOCUMENT = `(d.person_id = $1::uuid OR d.project_id IN ${MY_PROJECTS})`

export const getMemberDocument = async (id, userId) => (await sql(`${DOCUMENT_SELECT} WHERE d.id = $2 AND ${MEMBER_DOCUMENT}`, [userId, id]))[0] || null

export const getMemberDocumentFile = async (id, userId) =>
  (
    await sql(
      `SELECT d.name, d.mime, f.data FROM documents d JOIN document_files f ON f.document_id = d.id WHERE d.id = $2 AND ${MEMBER_DOCUMENT}`,
      [userId, id]
    )
  )[0] || null
