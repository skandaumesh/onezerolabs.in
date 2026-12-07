import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Download, Info } from 'lucide-react'
import { FileIcon } from '@/components/DocumentRows'
import { ActionForm, ConfirmSubmit } from '@/components/forms'
import { PdfViewer } from '@/components/PdfViewer'
import { SheetButton } from '@/components/Sheet'
import { ShareFile } from '@/components/ShareFile'
import { BUTTON_DANGER, BUTTON_TILE, BUTTON_TILE_PRIMARY, Card, PageHeader } from '@/components/ui'
import { deleteMyDocument } from '@/lib/actions/team'
import { getUser, requireMember } from '@/lib/auth'
import { formatDateTime } from '@/lib/dates.mjs'
import { formatBytes, KIND_LABEL, typeOfMime } from '@/lib/documents.mjs'
import { isUuid } from '@/lib/forms'
import { getMemberDocument } from '@/lib/queries'

export async function generateMetadata({ params }) {
  const { id } = await params
  const user = await getUser()
  const doc = user && isUuid(id) ? await getMemberDocument(id, user.id) : null
  return { title: doc?.name ?? 'Not found' }
}

function Detail({ label, children }) {
  return (
    <li className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <span className="shrink-0 text-sub text-muted">{label}</span>
      <span className="min-w-0 break-words text-right text-sub text-ink">{children}</span>
    </li>
  )
}

/** Details, and delete for a file they uploaded. Beside the file on a computer; in Info on a phone. */
function DocumentInfo({ doc, kind, mine }) {
  return (
    <>
      <Card title="Details">
        <ul className="rows pb-1.5">
          <Detail label="Kind">{KIND_LABEL[kind] ?? 'File'}</Detail>
          <Detail label="Size">{formatBytes(doc.size)}</Detail>
          <Detail label="Added">
            {formatDateTime(doc.created_at)}
            {doc.uploaded_by_name ? ` by ${doc.uploaded_by_name}` : ''}
          </Detail>
          <Detail label="In">
            {doc.project_id ? (
              <Link href={`/team/projects/${doc.project_id}`} className="text-accent">
                {doc.project_name}
              </Link>
            ) : (
              <Link href="/team/docs" className="text-accent">
                My documents
              </Link>
            )}
          </Detail>
        </ul>
      </Card>

      {mine && (
        <ActionForm action={deleteMyDocument} errorTitle="Couldn’t Delete">
          <input type="hidden" name="id" value={doc.id} />
          <ConfirmSubmit
            title={`Delete ${doc.name}?`}
            message={doc.project_id ? 'It’s deleted for everyone on the project. This can’t be undone.' : 'This can’t be undone.'}
            className={BUTTON_DANGER}
          >
            Delete file
          </ConfirmSubmit>
        </ActionForm>
      )}
    </>
  )
}

/** One of their files, opened as in Documents: the file itself, with its details. */
export default async function TeamDocumentPage({ params }) {
  const user = await requireMember()
  const { id } = await params
  const doc = isUuid(id) ? await getMemberDocument(id, user.id) : null
  if (!doc) notFound()

  const type = typeOfMime(doc.mime)
  const isPdf = type.kind === 'pdf'
  const isImage = type.kind === 'image' && type.inline
  const href = `/team/docs/${doc.id}/raw`
  const back = doc.project_id ? { href: `/team/projects/${doc.project_id}`, label: doc.project_name } : { href: '/team/docs', label: 'Docs' }
  const info = <DocumentInfo doc={doc} kind={type.kind} mine={doc.uploaded_by === user.id} />
  const button = BUTTON_TILE

  return (
    <>
      <PageHeader back={back} eyebrow={doc.project_id ? doc.project_name : 'My documents'} title={doc.name} />

      <div className="mb-4 flex flex-wrap gap-2">
        <a href={`${href}?download`} download={doc.name} className={isPdf || isImage ? button : BUTTON_TILE_PRIMARY}>
          <Download size={16} aria-hidden="true" />
          Download
        </a>
        <ShareFile href={href} fileName={doc.name} title={doc.name} type={doc.mime} className={button} />
        {isPdf && (
          <SheetButton
            title="Info"
            className={`${button} lg:hidden`}
            label={
              <>
                <Info size={16} aria-hidden="true" />
                Info
              </>
            }
          >
            <div className="space-y-4 px-4 pb-4 pt-1">{info}</div>
          </SheetButton>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {isPdf && <PdfViewer src={href} name={doc.name} />}
          {isImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={href} alt={doc.name} className="card-surface max-h-[78vh] w-full rounded-card bg-surface object-contain" />
          )}
          {!isPdf && !isImage && (
            <div className="card-surface flex flex-col items-center gap-3 rounded-card bg-surface px-5 py-10 text-center">
              <FileIcon mime={doc.mime} large />
              <p className="text-sub text-muted">
                {KIND_LABEL[type.kind] ?? 'File'} · {formatBytes(doc.size)}
                <br />
                Download it to open it in its own app.
              </p>
            </div>
          )}
        </div>

        <div className={`min-w-0 space-y-4 ${isPdf ? 'hidden lg:block' : ''}`}>{info}</div>
      </div>
    </>
  )
}
