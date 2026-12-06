import 'server-only'

import { createHash, randomBytes } from 'node:crypto'
import { headers } from 'next/headers'
import { sql } from '@/lib/db.mjs'

/** How long an invite link works. */
export const INVITE_DAYS = 7

const hashToken = (token) => createHash('sha256').update(token).digest('hex')

/**
 * A new one-time link for an employee to set their password: for a first
 * sign-in, or when they have forgotten it. Any older link for them stops
 * working. Returns the token; only its hash is stored.
 */
export async function newInvite(userId, createdBy) {
  const token = randomBytes(32).toString('base64url')
  await sql('UPDATE invites SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [userId])
  await sql(
    `INSERT INTO invites (user_id, token_hash, expires_at, created_by)
     VALUES ($1, $2, now() + make_interval(days => $3), $4)`,
    [userId, hashToken(token), INVITE_DAYS, createdBy]
  )
  return token
}

/** The full link to send. On the live site employees use team.onezerolabs.in. */
export async function inviteLink(token) {
  const host = (await headers()).get('host') ?? 'localhost'
  const base = host.endsWith('onezerolabs.in') ? 'https://team.onezerolabs.in' : `http://${host}`
  return `${base}/join/${token}`
}

/** The employee an unused, unexpired link belongs to, or null. A switched-off employee's link does nothing. */
export async function findInvite(token) {
  if (typeof token !== 'string' || !/^[\w-]{20,100}$/.test(token)) return null
  const [row] = await sql(
    `SELECT i.id AS invite_id, u.id, u.name, u.email, (u.password_hash IS NOT NULL) AS joined
     FROM invites i JOIN users u ON u.id = i.user_id
     WHERE i.token_hash = $1 AND i.used_at IS NULL AND i.expires_at > now() AND u.active AND u.role = 'employee'`,
    [hashToken(token)]
  )
  return row ?? null
}
