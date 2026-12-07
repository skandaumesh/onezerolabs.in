import { NextResponse } from 'next/server'
import { getUser } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { colourFor, docOfRoom, isDocMember, liveblocks, liveEditing } from '@/lib/docs'

/**
 * The editor asks here before it joins a doc's room. Liveblocks lets someone in
 * only with a token from this route, so this is the check that keeps a doc to
 * the people invited: a signed-in, active member of the team, in that doc, and
 * only that room. Their name and colour ride along for the cursors.
 */
export async function POST(request) {
  const user = await getUser()
  if (!user) return new NextResponse('Sign in again.', { status: 403 })
  if (!liveEditing()) return new NextResponse('Live editing is not set up.', { status: 403 })

  const { room } = await request.json().catch(() => ({}))
  const docId = docOfRoom(room)
  if (!docId || !(await isDocMember(docId, user.id))) return new NextResponse('Not in this doc.', { status: 403 })

  const session = liveblocks().prepareSession(user.id, {
    userInfo: { name: user.name, color: colourFor(user.id), avatar: avatarUrl(user.id, user.avatar_v) },
  })
  session.allow(room, session.FULL_ACCESS)
  const { status, body } = await session.authorize()
  return new NextResponse(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
}
