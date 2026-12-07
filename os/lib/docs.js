import 'server-only'

import { Liveblocks } from '@liveblocks/node'
import { avatarVersion } from '@/lib/avatar.mjs'
import { sql } from '@/lib/db.mjs'
import { isUuid } from '@/lib/forms'

// Docs: pages people write together. The text lives in a Liveblocks room while
// it is being typed; the docs table holds who may open it and a copy of it.

/** Live typing needs a Liveblocks key. Without one a doc can still be listed, shared and deleted. */
export const liveEditing = () => Boolean(process.env.LIVEBLOCKS_SECRET_KEY)

let client = null
export const liveblocks = () => (client ??= new Liveblocks({ secret: process.env.LIVEBLOCKS_SECRET_KEY }))

/** One room per doc. */
export const roomOf = (docId) => `doc:${docId}`

/** The doc a room belongs to, or null for anything that is not a doc's room. */
export const docOfRoom = (room) => {
  const id = typeof room === 'string' && room.startsWith('doc:') ? room.slice(4) : null
  return isUuid(id) ? id : null
}

/** Where a person's docs are: founders in the OS, employees in their workspace. */
export const docsHome = (role) => (role === 'founder' ? '/docs' : '/team/docs')

// Apple's system colours, for each person's cursor and name tag. The same
// person always gets the same colour, on every device.
const COLOURS = ['#0A84FF', '#FF9F0A', '#30D158', '#BF5AF2', '#FF375F', '#64D2FF', '#FFD60A', '#5E5CE6', '#AC8E68', '#FF6482']
export const colourFor = (userId) => {
  let h = 0
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLOURS[h % COLOURS.length]
}

const DOC_FIELDS = `d.id, d.title, d.preview, d.created_by, d.created_at, d.updated_at, o.name AS owner_name, e.name AS updated_by_name`
const DOC_FROM = `FROM docs d LEFT JOIN users o ON o.id = d.created_by LEFT JOIN users e ON e.id = d.updated_by`

/** Only docs this person was invited to, or started. Being a founder opens nothing by itself. */
const MY_DOCS = `(SELECT doc_id FROM doc_members WHERE user_id = $1::uuid)`

export const listMyDocs = (userId) => sql(`SELECT ${DOC_FIELDS} ${DOC_FROM} WHERE d.id IN ${MY_DOCS} ORDER BY d.updated_at DESC`, [userId])

/** A doc this person may open, with its saved copy, or null. */
export const getMyDoc = async (id, userId) =>
  isUuid(id) ? ((await sql(`SELECT ${DOC_FIELDS}, d.content ${DOC_FROM} WHERE d.id = $2 AND d.id IN ${MY_DOCS}`, [userId, id]))[0] ?? null) : null

export const isDocMember = async (docId, userId) =>
  (await sql('SELECT 1 FROM doc_members WHERE doc_id = $1 AND user_id = $2', [docId, userId])).length > 0

/** Everyone in a doc, its owner first. */
export const listDocMembers = (docId) =>
  sql(
    `SELECT u.id, u.name, u.role, u.job_title, u.active, ${avatarVersion()} AS avatar_v, m.doc_id
     FROM doc_members m JOIN users u ON u.id = m.user_id
     JOIN docs d ON d.id = m.doc_id
     WHERE m.doc_id = $1 ORDER BY u.id = d.created_by DESC, m.added_at`,
    [docId]
  )

/** The people shown on each doc in a list: up to four faces per doc. */
export const listMembersOfDocs = async (docIds) => {
  if (!docIds.length) return new Map()
  const rows = await sql(
    `SELECT m.doc_id, u.id, u.name, ${avatarVersion()} AS avatar_v
     FROM doc_members m JOIN users u ON u.id = m.user_id
     WHERE m.doc_id = ANY($1::uuid[]) ORDER BY m.added_at`,
    [docIds]
  )
  const byDoc = new Map()
  for (const r of rows) byDoc.set(r.doc_id, [...(byDoc.get(r.doc_id) ?? []), r])
  return byDoc
}
