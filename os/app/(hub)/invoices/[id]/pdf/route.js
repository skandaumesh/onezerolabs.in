import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { NextResponse } from 'next/server'
import { getUser, isFounder } from '@/lib/auth'
import { isUuid } from '@/lib/forms'
import { loadPdfFonts, renderInvoicePdf } from '@/lib/invoice-pdf.mjs'
import { getInvoice, getSettings, listInvoiceItems } from '@/lib/queries'

/**
 * The PDF of one invoice. This path is not under a page or the hub layout's
 * check, so it confirms the session itself. It opens in place, where the app
 * draws it, and saves as a file when asked for with ?download.
 */
export async function GET(request, { params }) {
  // Founders only: an employee's documents come through /team/files, which checks they may see each one.
  const user = await getUser()
  if (!isFounder(user)) return NextResponse.redirect(new URL(user ? '/team' : '/login', request.url))

  const { id } = await params
  const invoice = isUuid(id) ? await getInvoice(id) : null
  if (!invoice) return new NextResponse('Not found', { status: 404 })

  const { default: pdfmakeModule } = await import('pdfmake/js/index.js')
  const pdfmake = pdfmakeModule.default || pdfmakeModule

  const [items, settings, logoFile] = await Promise.all([
    listInvoiceItems(id),
    getSettings(),
    readFile(path.join(process.cwd(), 'public', 'logo-print.png')).catch(() => null),
    loadPdfFonts(pdfmake),
  ])

  // The fonts and logo arrive as data, so a document never fetches anything or opens a file.
  pdfmake.setUrlAccessPolicy(() => false)
  pdfmake.setLocalAccessPolicy(() => false)

  const logo = logoFile ? `data:image/png;base64,${logoFile.toString('base64')}` : null
  const buffer = await renderInvoicePdf(pdfmake, { invoice, items, settings, logo })

  const name = (invoice.number ?? `draft-${invoice.bill_to_name}`).replace(/[^\w-]+/g, '-')
  const inline = !new URL(request.url).searchParams.has('download')
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${name}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
