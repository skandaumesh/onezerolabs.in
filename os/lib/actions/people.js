'use server'

import { revalidatePath } from 'next/cache'
import { logChange } from '@/lib/audit'
import { requireUser } from '@/lib/auth'
import { sql, tx } from '@/lib/db.mjs'
import { text, uuid } from '@/lib/forms'
import { inviteLink, newInvite } from '@/lib/invites'
import { storeDocument } from '@/lib/store-document'

// The founders run the team from the OS. Every action here is founders-only.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** An active employee by id, or null. Founders are never changed from here. */
const findEmployee = async (id, { activeOnly = true } = {}) => {
  if (!id) return null
  const [row] = await sql(`SELECT id, name, active FROM users WHERE id = $1 AND role = 'employee'${activeOnly ? ' AND active' : ''}`, [id])
  return row ?? null
}

/** Adds an employee. They have no password yet: the link returned is how they choose one. */
export async function addMember(_prev, form) {
  const user = await requireUser()
  const name = text(form, 'name')
  const email = text(form, 'email')?.toLowerCase()
  if (!name) return { error: 'Enter their name.' }
  if (!email || !EMAIL.test(email)) return { error: 'Enter their email address.' }

  const [taken] = await sql('SELECT id FROM users WHERE email = $1', [email])
  if (taken) return { error: 'Someone on the team already uses that email.' }

  const [row] = await sql(`INSERT INTO users (name, email, role, job_title) VALUES ($1, $2, 'employee', $3) RETURNING id`, [name, email, text(form, 'job_title')])
  const link = await inviteLink(await newInvite(row.id, user.id))
  revalidatePath('/', 'layout')
  return { ok: true, link, name }
}

/** A fresh link for an employee to set a password: for a first sign-in, or a forgotten one. Older links stop working. */
export async function newSignInLink(_prev, form) {
  const user = await requireUser()
  const member = await findEmployee(uuid(form, 'id'))
  if (!member) return { error: 'Only an active employee can get a sign-in link.' }
  const link = await inviteLink(await newInvite(member.id, user.id))
  return { ok: true, link, name: member.name }
}

export async function updateMember(_prev, form) {
  await requireUser()
  const member = await findEmployee(uuid(form, 'id'), { activeOnly: false })
  const name = text(form, 'name')
  if (!member) return { error: 'This person is no longer on the team.' }
  if (!name) return { error: 'Enter their name.' }
  await sql('UPDATE users SET name = $2, job_title = $3 WHERE id = $1', [member.id, name, text(form, 'job_title')])
  revalidatePath('/', 'layout')
  return { ok: true }
}

/**
 * Switches an employee off or back on. Switched off, they are signed out at
 * once on every device, their phone stops getting reminders, and any unused
 * link stops working. Their work stays, so it can be handed to someone else.
 */
export async function setMemberActive(_prev, form) {
  await requireUser()
  const member = await findEmployee(uuid(form, 'id'), { activeOnly: false })
  if (!member) return { error: 'This person is no longer on the team.' }
  const active = text(form, 'active') === 'yes'

  await tx(async (t) => {
    await t.query('UPDATE users SET active = $2 WHERE id = $1', [member.id, active])
    if (!active) {
      await t.query('DELETE FROM devices WHERE user_id = $1', [member.id])
      await t.query('UPDATE invites SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [member.id])
    }
  })
  revalidatePath('/', 'layout')
  const first = member.name.split(' ')[0]
  return { ok: true, banner: active ? `${first} is back on` : `${first} is switched off` }
}

export async function addProjectMember(_prev, form) {
  const user = await requireUser()
  const projectId = uuid(form, 'project_id')
  const member = await findEmployee(uuid(form, 'user_id'))
  const [project] = projectId ? await sql('SELECT id FROM projects WHERE id = $1', [projectId]) : []
  if (!project) return { error: 'This project no longer exists.' }
  if (!member) return { error: 'Choose someone on the team.' }
  await sql('INSERT INTO project_members (project_id, user_id, added_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [projectId, member.id, user.id])
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function removeProjectMember(_prev, form) {
  await requireUser()
  await sql('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [uuid(form, 'project_id'), uuid(form, 'user_id')])
  revalidatePath('/', 'layout')
  return { ok: true }
}

/** A document for one employee only, such as their offer letter. They see it in their documents. */
export async function uploadForMember(_prev, form) {
  const user = await requireUser()
  const member = await findEmployee(uuid(form, 'person_id'), { activeOnly: false })
  if (!member) return { error: 'This person is no longer on the team.' }
  const result = await storeDocument(user, form.get('file'), { personId: member.id })
  if (!result.error) revalidatePath('/', 'layout')
  return result
}

/** Documentation for a project. Everyone working on it sees it. */
export async function uploadToProject(_prev, form) {
  const user = await requireUser()
  const projectId = uuid(form, 'project_id')
  const [project] = projectId ? await sql('SELECT id FROM projects WHERE id = $1', [projectId]) : []
  if (!project) return { error: 'This project no longer exists.' }
  const result = await storeDocument(user, form.get('file'), { projectId })
  if (!result.error) revalidatePath('/', 'layout')
  return result
}

/** Deletes a person's or a project's document. Files in folders are deleted from Documents. */
export async function deleteLinkedDocument(_prev, form) {
  const user = await requireUser()
  const id = uuid(form, 'id')
  await tx(async (t) => {
    const [doc] = await t.query(
      'SELECT name, person_id, project_id, size FROM documents WHERE id = $1 AND (person_id IS NOT NULL OR project_id IS NOT NULL) FOR UPDATE',
      [id]
    )
    if (!doc) return
    await t.query('DELETE FROM documents WHERE id = $1', [id])
    await logChange(t, user, { action: 'delete', entity: 'document', entityId: id, summary: `Deleted ${doc.name}`, before: doc })
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}
