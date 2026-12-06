import { Trash2 } from 'lucide-react'
import { FileIcon } from '@/components/DocumentRows'
import { ActionForm, ConfirmSubmit } from '@/components/forms'
import { formatDay, todayIST } from '@/lib/dates.mjs'
import { formatBytes } from '@/lib/documents.mjs'

/**
 * A person's or a project's document: opens at `href`, and shows a delete
 * button when `deleteAction` is given (the action still checks who may delete).
 */
export function LinkedDocRow({ doc, href, deleteAction = null }) {
  const today = todayIST()
  const detail = [formatBytes(doc.size), formatDay(todayIST(new Date(doc.created_at)), today), doc.uploaded_by_name && `by ${doc.uploaded_by_name}`].filter(Boolean)
  return (
    <li className="row-press flex items-center gap-3 py-2.5 pl-4 pr-2">
      <FileIcon mime={doc.mime} />
      <span className="min-w-0 flex-1">
        <a href={href} target="_blank" rel="noopener" className="block break-words text-body text-ink after:absolute after:inset-0 md:text-sub">
          {doc.name}
        </a>
        <span className="block break-words text-foot text-muted">{detail.join(' · ')}</span>
      </span>
      {deleteAction && (
        <ActionForm action={deleteAction} success="File deleted" errorTitle="Couldn’t Delete" className="relative z-10">
          <input type="hidden" name="id" value={doc.id} />
          <ConfirmSubmit
            title="Delete File?"
            message={`“${doc.name}” is deleted for everyone who can see it.`}
            aria-label={`Delete ${doc.name}`}
            className="press flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-late"
          >
            <Trash2 size={16} aria-hidden="true" />
          </ConfirmSubmit>
        </ActionForm>
      )}
    </li>
  )
}
