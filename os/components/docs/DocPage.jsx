import Link from 'next/link'
import { ChevronLeft, UserPlus, X } from 'lucide-react'
import { DocEditor } from '@/components/docs/DocEditor'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/forms'
import { SheetButton } from '@/components/Sheet'
import { Avatar, BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY } from '@/components/ui'
import { deleteDoc, inviteToDoc, leaveDoc, removeFromDoc } from '@/lib/actions/docs'
import { avatarUrl } from '@/lib/avatar.mjs'
import { listDocMembers, liveEditing, roomOf } from '@/lib/docs'
import { listTeam } from '@/lib/queries'

const roleOf = (p) => p.job_title || (p.role === 'founder' ? 'Co-Founder' : 'Team')

/** Who is in the doc, who else can be invited, and leaving or deleting it. */
function Share({ doc, user, members, invitable }) {
  const owner = doc.created_by === user.id
  const name = doc.title || 'Untitled doc'
  return (
    <div className="space-y-5 px-4 pb-4 pt-1">
      <section>
        <h3 className="mb-1.5 px-1 text-foot font-medium text-muted">In this doc</h3>
        <ul className="rows rounded-2xl bg-field">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
              <Avatar name={m.name} photo={avatarUrl(m.id, m.avatar_v)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body text-ink md:text-sub">
                  {m.name}
                  {m.id === user.id && <span className="text-muted"> (you)</span>}
                </span>
                <span className="block truncate text-foot text-muted">{m.id === doc.created_by ? 'Started this doc' : roleOf(m)}</span>
              </span>
              {owner && m.id !== user.id && (
                <ActionForm action={removeFromDoc} errorTitle="Couldn’t Remove">
                  <input type="hidden" name="doc_id" value={doc.id} />
                  <input type="hidden" name="user_id" value={m.id} />
                  <ConfirmSubmit
                    title={`Take ${m.name} Off?`}
                    message="They stop being able to open this doc. What they wrote stays in it."
                    confirm="Take Off"
                    aria-label={`Take ${m.name} off this doc`}
                    className="press -mr-1.5 flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-late"
                  >
                    <X size={17} aria-hidden="true" />
                  </ConfirmSubmit>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-1.5 px-1 text-foot font-medium text-muted">Invite</h3>
        {invitable.length ? (
          <ActionForm action={inviteToDoc} errorTitle="Couldn’t Invite" className="space-y-3">
            <input type="hidden" name="doc_id" value={doc.id} />
            <ul className="rows rounded-2xl bg-field">
              {invitable.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5">
                    <Avatar name={p.name} photo={avatarUrl(p.id, p.avatar_v)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body text-ink md:text-sub">{p.name}</span>
                      <span className="block truncate text-foot text-muted">{roleOf(p)}</span>
                    </span>
                    <input type="checkbox" name="user_id" value={p.id} className="h-5 w-5 shrink-0 accent-accent-fill" />
                  </label>
                </li>
              ))}
            </ul>
            <Submit className={`${BUTTON_PRIMARY} w-full`}>Invite</Submit>
            <p className="px-1 text-foot text-muted">They get a notification, and the doc appears in their Docs.</p>
          </ActionForm>
        ) : (
          <p className="px-1 text-foot text-muted">Everyone on the team is in this doc.</p>
        )}
      </section>

      {owner ? (
        <ActionForm action={deleteDoc} errorTitle="Couldn’t Delete">
          <input type="hidden" name="doc_id" value={doc.id} />
          <ConfirmSubmit title={`Delete ${name}?`} message="It’s deleted for everyone in it. This can’t be undone." className={`${BUTTON_DANGER} w-full`}>
            Delete Doc
          </ConfirmSubmit>
        </ActionForm>
      ) : (
        <ActionForm action={leaveDoc} errorTitle="Couldn’t Leave">
          <input type="hidden" name="doc_id" value={doc.id} />
          <ConfirmSubmit title={`Leave ${name}?`} message="You stop seeing it. Someone in it can invite you back." confirm="Leave" className={`${BUTTON_SECONDARY} w-full`}>
            Leave Doc
          </ConfirmSubmit>
        </ActionForm>
      )}
    </div>
  )
}

/** One doc, open to write in, with Share at the top. */
export async function DocPage({ user, doc, back }) {
  const [members, team] = await Promise.all([listDocMembers(doc.id), listTeam()])
  const inDoc = new Set(members.map((m) => m.id))
  const invitable = team.filter((p) => !inDoc.has(p.id))

  const share = (
    <SheetButton
      title="Share"
      className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-fill px-3.5 text-sub font-medium text-ink hover:bg-fill-hover"
      label={
        <>
          <UserPlus size={16} aria-hidden="true" />
          Share
          {members.length > 1 && <span className="text-muted tabular-nums">{members.length}</span>}
        </>
      }
    >
      <Share doc={doc} user={user} members={members} invitable={invitable} />
    </SheetButton>
  )

  return (
    <>
      <h1 className="sr-only">{doc.title || 'Untitled doc'}</h1>
      {liveEditing() ? (
        <DocEditor
          docId={doc.id}
          room={roomOf(doc.id)}
          back={back}
          saved={{ title: doc.title, preview: doc.preview }}
          initialContent={doc.content}
          actions={share}
        />
      ) : (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <Link href={back.href} className="press -ml-1.5 inline-flex min-h-11 items-center gap-0.5 text-body text-accent md:text-sub">
              <ChevronLeft size={20} strokeWidth={2.25} aria-hidden="true" />
              {back.label}
            </Link>
            {share}
          </div>
          <div role="alert" className="card-surface rounded-card bg-surface px-5 py-10 text-center">
            <p className="text-body font-medium text-ink">Live editing isn’t switched on</p>
            <p className="mx-auto mt-1 max-w-md text-sub text-muted">This server has no Liveblocks key yet, so docs can be shared but not written in. Ask a founder to add it.</p>
          </div>
        </>
      )}
    </>
  )
}
