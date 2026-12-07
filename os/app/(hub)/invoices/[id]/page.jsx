import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Download, Pencil, Trash2 } from 'lucide-react'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/forms'
import { PdfViewer } from '@/components/PdfViewer'
import { ShareFile } from '@/components/ShareFile'
import { SheetButton } from '@/components/Sheet'
import { Badge, BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_TILE, BUTTON_TILE_PRIMARY, Card, Field, Input, PageHeader } from '@/components/ui'
import { cancelInvoice, deleteDraft, deletePayment, issueInvoice, recordPayment, reviseInvoice } from '@/lib/actions/invoices'
import { getUser, requireUser } from '@/lib/auth'
import { formatDateTime, formatDay, todayIST } from '@/lib/dates.mjs'
import { isUuid } from '@/lib/forms'
import { invoiceState, invoiceTotals } from '@/lib/invoice.mjs'
import { formatINR } from '@/lib/money.mjs'
import { getInvoice, getSettings, listHistory, listInvoicePayments } from '@/lib/queries'

export async function generateMetadata({ params }) {
  const { id } = await params
  const invoice = (await getUser()) && isUuid(id) ? await getInvoice(id) : null
  return { title: invoice ? invoice.number ?? 'Draft invoice' : 'Not found' }
}

function Detail({ label, children }) {
  return (
    <li className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <span className="shrink-0 text-sub text-muted">{label}</span>
      <span className="min-w-0 break-words text-right text-sub text-ink tabular-nums">{children}</span>
    </li>
  )
}

export default async function InvoicePage({ params }) {
  await requireUser()
  const { id } = await params
  const invoice = isUuid(id) ? await getInvoice(id) : null
  if (!invoice) notFound()

  const today = todayIST()
  const [payments, history, settings] = await Promise.all([listInvoicePayments(id), listHistory('invoice', id), getSettings()])
  const seller = invoice.seller ?? settings
  const totals = invoiceTotals(invoice.subtotal, invoice.gst_rate, seller.state, invoice.bill_to_state)
  const balance = Math.round((totals.total - invoice.paid) * 100) / 100
  const state = invoiceState({ ...invoice, total: totals.total }, today)
  const isDraft = invoice.status === 'draft'
  const canPay = invoice.status === 'issued'
  // An issued invoice is corrected by cancelling it into a new draft, which only works before any payment.
  const canRevise = canPay && invoice.paid === 0
  const pdfHref = `/invoices/${id}/pdf`
  const pdfName = `${(invoice.number ?? `draft-${invoice.bill_to_name}`).replace(/[^\w-]+/g, '-')}.pdf`
  // The PDF shows the number and what is still due, so the viewer reloads when either changes.
  const viewSrc = `${pdfHref}?v=${invoice.status}-${invoice.paid}`
  const button = BUTTON_TILE
  // Issuing or taking a payment gets a whole row on a phone; the rest share the row below.
  const primary = `${BUTTON_PRIMARY} basis-full whitespace-nowrap sm:basis-auto`

  return (
    <>
      <PageHeader
        back={{ href: '/invoices', label: 'Invoices' }}
        eyebrow={<Badge tone={state.tone}>{state.text}</Badge>}
        title={invoice.number ?? 'Draft invoice'}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {/* These two stay mounted once used up (issued, or paid in full), so the banner saying so still shows. */}
        <ActionForm action={issueInvoice} errorTitle="Can’t Issue Invoice" success="Invoice issued" className="contents">
          {isDraft && (
            <>
              <input type="hidden" name="id" value={id} />
              <ConfirmSubmit
                title="Issue This Invoice?"
                message="It gets its number and can no longer be edited."
                confirm="Issue"
                destructive={false}
                className={primary}
              >
                Issue invoice
              </ConfirmSubmit>
            </>
          )}
        </ActionForm>
        {(canPay || invoice.status === 'paid') && (
          <SheetButton label="Record payment" title="Record payment" className={canPay ? primary : 'hidden'}>
            <ActionForm action={recordPayment} closeOnSuccess success="Payment recorded" className="grid grid-cols-2 gap-3 px-4 pb-4 pt-1">
              <input type="hidden" name="invoice_id" value={id} />
              <Field label="Amount (₹)">
                <Input name="amount" required inputMode="decimal" defaultValue={balance} autoComplete="off" data-autofocus />
              </Field>
              <Field label="Received on">
                <Input type="date" name="paid_on" required defaultValue={today} />
              </Field>
              <Field label="How">
                <Input name="method" placeholder="UPI, bank transfer" autoComplete="off" />
              </Field>
              <Field label="Reference">
                <Input name="reference" placeholder="Optional" autoComplete="off" />
              </Field>
              <div className="col-span-2">
                <Submit className={`${BUTTON_PRIMARY} w-full`}>Save payment</Submit>
              </div>
            </ActionForm>
          </SheetButton>
        )}
        <a href={`${pdfHref}?download`} download={pdfName} className={isDraft || canPay ? button : BUTTON_TILE_PRIMARY}>
          <Download size={16} aria-hidden="true" />
          Download
        </a>
        <ShareFile href={pdfHref} fileName={pdfName} title={invoice.number ?? 'Invoice'} className={button} />
        {isDraft && (
          <Link href={`/invoices/${id}/edit`} className={button}>
            <Pencil size={16} aria-hidden="true" />
            Edit
          </Link>
        )}
        {canRevise && (
          <ActionForm action={reviseInvoice} errorTitle="Can’t Edit Invoice" className="contents">
            <input type="hidden" name="id" value={id} />
            <ConfirmSubmit
              title={`Edit ${invoice.number}?`}
              message={`An issued invoice can’t change, as the client may already have it. ${invoice.number} will be cancelled, and a copy opens as a draft for you to fix and issue with a new number.`}
              confirm="Edit a Copy"
              dismiss="Keep Invoice"
              className={button}
            >
              <Pencil size={16} aria-hidden="true" />
              Edit
            </ConfirmSubmit>
          </ActionForm>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <PdfViewer key={viewSrc} src={viewSrc} name={invoice.number ?? `Draft invoice for ${invoice.bill_to_name}`} />
        </div>

        {/* Beside the invoice on a computer, below it on a phone. */}
        <div className="min-w-0 space-y-4">
          <Card title="Details">
            <ul className="rows pb-1.5">
              <Detail label="Client">
                <Link href={`/clients/${invoice.company_id}`} className="text-accent">
                  {invoice.company_name}
                </Link>
              </Detail>
              <Detail label="Total">{formatINR(totals.total)}</Detail>
              {invoice.paid > 0 && <Detail label="Received">{formatINR(invoice.paid)}</Detail>}
              {canPay && <Detail label="Still to come">{formatINR(Math.max(0, balance))}</Detail>}
              <Detail label="Invoice date">{formatDay(invoice.issue_date, today)}</Detail>
              <Detail label="Due">{invoice.due_date ? formatDay(invoice.due_date, today) : 'Not set'}</Detail>
            </ul>
          </Card>

          {payments.length > 0 && (
            <Card title="Payments" count={payments.length}>
              <ul className="rows">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-1.5 pl-4 pr-2">
                    <div className="min-w-0">
                      <div className="text-body font-medium text-ink tabular-nums md:text-sub">{formatINR(p.amount)}</div>
                      <div className="break-words text-foot text-muted">
                        {[formatDay(p.paid_on, today), p.method, p.reference].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <ActionForm action={deletePayment} errorTitle="Couldn’t Remove">
                      <input type="hidden" name="id" value={p.id} />
                      <ConfirmSubmit
                        title="Remove Payment?"
                        message={`This ${formatINR(p.amount)} payment will come off the invoice.`}
                        confirm="Remove"
                        aria-label={`Remove ${formatINR(p.amount)} payment`}
                        className="press flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-late"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </ConfirmSubmit>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {history.length > 0 && (
            <Card title="History">
              <ul className="rows pb-1">
                {history.map((h) => (
                  <li key={h.id} className="px-4 py-2.5">
                    <div className="break-words text-sub text-ink">{h.summary}</div>
                    <div className="mt-0.5 text-foot text-muted">
                      {[h.user_name, formatDateTime(h.at)].filter(Boolean).join(' · ')}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {isDraft && (
            <ActionForm action={deleteDraft} errorTitle="Couldn’t Delete">
              <input type="hidden" name="id" value={id} />
              <ConfirmSubmit title="Delete Draft?" message="This can’t be undone." className={BUTTON_DANGER}>
                Delete draft
              </ConfirmSubmit>
            </ActionForm>
          )}
          {canPay && (
            <ActionForm action={cancelInvoice} errorTitle="Can’t Cancel Invoice">
              <input type="hidden" name="id" value={id} />
              <ConfirmSubmit title={`Cancel ${invoice.number}?`} message="Its number stays used." confirm="Cancel Invoice" dismiss="Keep Invoice" className={BUTTON_DANGER}>
                Cancel invoice
              </ConfirmSubmit>
            </ActionForm>
          )}
        </div>
      </div>
    </>
  )
}
