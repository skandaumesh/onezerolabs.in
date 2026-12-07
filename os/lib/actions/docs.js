'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { logChange } from '@/lib/audit'
import { requireMember } from '@/lib/auth'
import { sql, tx } from '@/lib/db.mjs'
import { docsHome, liveblocks, liveEditing, roomOf } from '@/lib/docs'
import { isUuid, uuid } from '@/lib/forms'
import { pushTo } from '@/lib/push.mjs'

// Docs are written by founders and employees alike, so every action here takes
// any active member, then checks they are in the doc they are changing. Only
// the people invited to a doc can open it, change it or see who is in it.

const TITLE_MAX = 200
const PREVIEW_MAX = 280
// A doc's saved copy. Far more than anyone types; it stops a runaway save filling the database.
const CONTENT_MAX = 2 * 1024 * 1024
// A new doc nobody has typed in, left for this long, is cleared away, as Notes does.
const UNTOUCHED_HOURS = 1

/** The doc, if this person is in it, locked for the change. */
const lockMyDoc = async (t, id, userId) =>
  id
    ? ((await t.query(
        `SELECT d.id, d.title, d.created_by FROM docs d
         WHERE d.id = $1 AND EXISTS (SELECT 1 FROM doc_members m WHERE m.doc_id = d.id AND m.user_id = $2) FOR UPDATE`,
        [id, userId]
      ))[0] ?? null)
    : null

const nameOf = (doc) => doc.title || 'Untitled doc'

/** Starts a doc, with its writer in it, and opens it. */
export async function createDoc() {
  const user = await requireMember()
  const id = await tx(async (t) => {
    // Their own docs from earlier that nobody typed in or was invited to.
    await t.query(
      `DELETE FROM docs d WHERE d.created_by = $1 AND d.content IS NULL AND d.title = ''
         AND d.created_at < now() - make_interval(hours => $2)
         AND NOT EXISTS (SELECT 1 FROM doc_members m WHERE m.doc_id = d.id AND m.user_id <> $1)`,
      [user.id, UNTOUCHED_HOURS]
    )
    const [doc] = await t.query('INSERT INTO docs (created_by, updated_by) VALUES ($1, $1) RETURNING id', [user.id])
    await t.query('INSERT INTO doc_members (doc_id, user_id, added_by) VALUES ($1, $2, $2)', [doc.id, user.id])
    return doc.id
  })
  redirect(`${docsHome(user.role)}/${id}`)
}

/** Lets more people in. Anyone in a doc can invite, as in Google Docs; each one hears about it. */
export async function inviteToDoc(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'doc_id')
  const wanted = [...new Set(form.getAll('user_id'))].filter(isUuid)
  if (!wanted.length) return { error: 'Choose who to invite.' }

  const result = await tx(async (t) => {
    const doc = await lockMyDoc(t, id, user.id)
    if (!doc) return { error: 'This doc no longer exists, or you were taken off it.' }
    const people = await t.query(
      `SELECT u.id, u.name, u.role FROM users u
       WHERE u.id = ANY($1::uuid[]) AND u.active
         AND NOT EXISTS (SELECT 1 FROM doc_members m WHERE m.doc_id = $2 AND m.user_id = u.id)`,
      [wanted, doc.id]
    )
    if (!people.length) return { error: 'They’re already in this doc.' }
    const title = `${user.name} invited you to a doc`
    const notices = []
    for (const p of people) {
      await t.query('INSERT INTO doc_members (doc_id, user_id, added_by) VALUES ($1, $2, $3)', [doc.id, p.id, user.id])
      const url = `${docsHome(p.role)}/${doc.id}`
      const [n] = await t.query(
        `INSERT INTO notifications (user_id, kind, title, body, url, actor_id) VALUES ($1, 'doc', $2, $3, $4, $5) RETURNING id`,
        [p.id, title, nameOf(doc), url, user.id]
      )
      notices.push({ id: n.id, userId: p.id, title, body: nameOf(doc), url })
    }
    const names = people.map((p) => p.name)
    await logChange(t, user, { action: 'update', entity: 'doc', entityId: doc.id, summary: `Invited ${names.join(', ')} to ${nameOf(doc)}` })
    return { notices, names }
  })
  if (result.error) return result

  after(async () => {
    for (const n of result.notices) await pushTo([n.userId], { type: 'notify', id: n.id, title: n.title, body: n.body, url: n.url })
  })
  revalidatePath('/', 'layout')
  const firsts = result.names.map((n) => n.split(' ')[0])
  return { ok: true, banner: `${firsts.length > 2 ? `${firsts.length} people` : firsts.join(' and ')} can open it now` }
}

/** The doc's owner takes someone off it. They stop seeing it at once. */
export async function removeFromDoc(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'doc_id')
  const personId = uuid(form, 'user_id')
  const result = await tx(async (t) => {
    const doc = await lockMyDoc(t, id, user.id)
    if (!doc) return { error: 'This doc no longer exists.' }
    if (doc.created_by !== user.id) return { error: 'Only the person who started this doc can take people off it.' }
    if (personId === user.id) return { error: 'You started this doc. Delete it instead.' }
    const [gone] = await t.query(
      `DELETE FROM doc_members m USING users u WHERE m.doc_id = $1 AND m.user_id = $2 AND u.id = m.user_id RETURNING u.name`,
      [doc.id, personId]
    )
    if (!gone) return { error: 'They’re no longer in this doc.' }
    await logChange(t, user, { action: 'update', entity: 'doc', entityId: doc.id, summary: `Took ${gone.name} off ${nameOf(doc)}` })
    // No banner: their row leaves the list, which says it.
    return { ok: true }
  })
  if (result.ok) revalidatePath('/', 'layout')
  return result
}

/** Someone invited takes themselves off a doc. */
export async function leaveDoc(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'doc_id')
  const result = await tx(async (t) => {
    const doc = await lockMyDoc(t, id, user.id)
    if (!doc) return { gone: true }
    if (doc.created_by === user.id) return { error: 'You started this doc. Delete it instead.' }
    await t.query('DELETE FROM doc_members WHERE doc_id = $1 AND user_id = $2', [doc.id, user.id])
    await logChange(t, user, { action: 'update', entity: 'doc', entityId: doc.id, summary: `Left ${nameOf(doc)}` })
    return { ok: true }
  })
  if (result.error) return result
  revalidatePath('/', 'layout')
  redirect(docsHome(user.role))
}

/** Only the person who started a doc can delete it, for everyone. */
export async function deleteDoc(_prev, form) {
  const user = await requireMember()
  const id = uuid(form, 'doc_id')
  const result = await tx(async (t) => {
    const doc = await lockMyDoc(t, id, user.id)
    if (!doc) return { gone: true }
    if (doc.created_by !== user.id) return { error: 'Only the person who started this doc can delete it. You can leave it instead.' }
    await t.query('DELETE FROM docs WHERE id = $1', [doc.id])
    await logChange(t, user, { action: 'delete', entity: 'doc', entityId: doc.id, summary: `Deleted ${nameOf(doc)}`, before: { title: doc.title } })
    return { ok: true }
  })
  if (result.error) return result
  // The live copy goes too. If Liveblocks is slow or down the doc is still gone
  // here, and nobody can open its room again.
  if (result.ok && liveEditing()) after(() => liveblocks().deleteRoom(roomOf(id)).catch(() => {}))
  revalidatePath('/', 'layout')
  redirect(docsHome(user.role))
}

const cleanLine = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/**
 * Keeps a copy of a doc as it is written: its first line as the title, a preview
 * for the list, and the whole content. The editor calls this a moment after the
 * person stops typing. Liveblocks holds the live text; this copy is what the list
 * shows, and what a doc is rebuilt from if its room is ever empty.
 */
export async function saveDoc(id, snapshot) {
  const user = await requireMember()
  if (!isUuid(id) || !snapshot || typeof snapshot !== 'object') return { error: 'Couldn’t save this doc.' }
  const content = snapshot.content && typeof snapshot.content === 'object' ? JSON.stringify(snapshot.content) : null
  if (!content || content.length > CONTENT_MAX) return { error: 'This doc is too long to keep a copy of.' }
  const rows = await sql(
    `UPDATE docs SET title = $3, preview = $4, content = $5::jsonb, updated_by = $2, updated_at = now()
     WHERE id = $1 AND EXISTS (SELECT 1 FROM doc_members m WHERE m.doc_id = $1 AND m.user_id = $2)
     RETURNING id`,
    [id, user.id, cleanLine(snapshot.title, TITLE_MAX), cleanLine(snapshot.preview, PREVIEW_MAX), content]
  )
  return rows.length ? { ok: true } : { error: 'You were taken off this doc.' }
}
