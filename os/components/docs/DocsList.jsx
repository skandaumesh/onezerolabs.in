import Link from 'next/link'
import { Plus } from 'lucide-react'
import { ActionForm, Submit } from '@/components/forms'
import { Avatar, BUTTON_PRIMARY, Card, Empty, PageHeader, Tabs } from '@/components/ui'
import { createDoc } from '@/lib/actions/docs'
import { avatarUrl } from '@/lib/avatar.mjs'
import { ago } from '@/lib/dates.mjs'
import { docsHome, listMembersOfDocs, listMyDocs } from '@/lib/docs'

/**
 * On an employee's phone, Docs and Files share one tab, so the five tabs stay
 * five. This switches between them. The sidebar on a computer lists both.
 */
export function TeamDocsTabs({ active }) {
  return (
    <div className="-mt-2 mb-4 md:hidden">
      <Tabs
        label="Docs and files"
        active={active}
        items={[
          { value: 'docs', label: 'Docs', href: '/team/docs' },
          { value: 'files', label: 'Files', href: '/team/files' },
        ]}
      />
    </div>
  )
}

/** Up to three faces of the people in a doc, overlapping, as on a shared note. */
export function Faces({ people = [], label }) {
  const shown = people.slice(0, 3)
  return (
    <span role="img" aria-label={label} className="flex shrink-0 items-center">
      {shown.map((p) => (
        <span key={p.id} className="-ml-2 rounded-full ring-2 ring-surface first:ml-0">
          <Avatar name={p.name} photo={avatarUrl(p.id, p.avatar_v)} />
        </span>
      ))}
      {people.length > shown.length && <span className="ml-1 text-foot text-muted tabular-nums">+{people.length - shown.length}</span>}
    </span>
  )
}

function NewDoc() {
  return (
    <ActionForm action={createDoc} errorTitle="Couldn’t Start a Doc">
      <Submit className={`${BUTTON_PRIMARY} whitespace-nowrap`}>
        <Plus size={18} aria-hidden="true" />
        New Doc
      </Submit>
    </ActionForm>
  )
}

/** Every doc this person is in, the last written first. */
export async function DocsList({ user, back, team = false }) {
  const docs = await listMyDocs(user.id)
  const members = await listMembersOfDocs(docs.map((d) => d.id))
  const home = docsHome(user.role)

  return (
    <>
      <PageHeader back={back} title="Docs" description="Write ideas together, live. Only the people you invite can open a doc." action={<NewDoc />} />
      {team && <TeamDocsTabs active="docs" />}
      <Card>
        {docs.length ? (
          <ul className="rows">
            {docs.map((d) => {
              const people = members.get(d.id) ?? []
              const others = people.filter((p) => p.id !== user.id)
              return (
                <li key={d.id} className="row-press flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <Link href={`${home}/${d.id}`} className="block truncate text-body font-medium text-ink after:absolute after:inset-0 md:text-sub">
                      {d.title || 'Untitled doc'}
                    </Link>
                    <span className="mt-0.5 block truncate text-foot text-muted">
                      <span className="mr-2 text-ink2">{ago(d.updated_at)}</span>
                      {d.preview || 'No text yet'}
                    </span>
                  </span>
                  {others.length > 0 && <Faces people={people} label={`With ${others.map((p) => p.name).join(', ')}`} />}
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty title="No docs yet" action={<NewDoc />}>
            Start a doc for an idea, a plan or a brainstorm, then invite the people you want to write it with. You’ll see each other type.
          </Empty>
        )}
      </Card>
    </>
  )
}
