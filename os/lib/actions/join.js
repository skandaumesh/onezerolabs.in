'use server'

import { redirect } from 'next/navigation'
import { startSession } from '@/lib/auth'
import { tx } from '@/lib/db.mjs'
import { text } from '@/lib/forms'
import { findInvite } from '@/lib/invites'
import { hashPassword, MIN_PASSWORD_LENGTH } from '@/lib/session.mjs'

const GONE = 'This link has expired or was already used. Ask a founder for a new one.'

/**
 * An employee opening their invite chooses their own password and is signed in.
 * Public, like signing in: the token is the only thing that counts. The link
 * works once, even if the form is sent twice at the same moment.
 */
export async function acceptInvite(_prev, form) {
  const token = text(form, 'token')
  const invite = await findInvite(token)
  if (!invite) return { error: GONE }

  const password = form.get('password')
  const again = form.get('again')
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.` }
  }
  if (password !== again) return { error: 'The two passwords do not match.' }

  const used = await tx(async (t) => {
    const [claimed] = await t.query('UPDATE invites SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING user_id', [invite.invite_id])
    if (!claimed) return false
    await t.query(`UPDATE users SET password_hash = $2 WHERE id = $1 AND role = 'employee' AND active`, [claimed.user_id, hashPassword(password)])
    return true
  })
  if (!used) return { error: GONE }

  await startSession(invite.id)
  redirect('/team')
}
