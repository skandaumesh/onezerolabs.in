import { NextResponse } from 'next/server'
import { getUser } from '@/lib/auth'
import { contentDisposition, typeOfMime } from '@/lib/documents.mjs'
import { isUuid } from '@/lib/forms'
import { getMemberDocumentFile } from '@/lib/queries'

/**
 * One of an employee's files: their own, or one in a project they work on. A
 * route is not under the team layout's check, so it checks the session and the
 * file itself. PDFs and images may open in place; everything else, and anything
 * asked for with ?download, saves as a file, so nothing uploaded can run as
 * part of the app.
 */
export async function GET(request, { params }) {
  const user = await getUser()
  if (!user) return NextResponse.redirect(new URL('/login', request.url))

  const { id } = await params
  const file = isUuid(id) ? await getMemberDocumentFile(id, user.id) : null
  if (!file) return new NextResponse('Not found', { status: 404 })

  const inline = Boolean(typeOfMime(file.mime).inline) && !new URL(request.url).searchParams.has('download')
  return new NextResponse(file.data, {
    headers: {
      'Content-Type': file.mime,
      'Content-Length': String(file.data.length),
      'Content-Disposition': contentDisposition(file.name, inline),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
