'use client'

import { startTransition, useActionState, useState } from 'react'
import { Copy, MessageCircle } from 'lucide-react'
import { ActionErrorAlert } from '@/components/Alert'
import { showBanner } from '@/components/Banner'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, Field, Input } from '@/components/ui'
import { addMember, newSignInLink } from '@/lib/actions/people'

/** The link, with Copy and Send on WhatsApp. It is shown once; a new one can always be made. */
function LinkBox({ link, name }) {
  const [copied, setCopied] = useState(false)
  const message = `Hi ${name.split(' ')[0]}, here is your OneZeroLabs Team sign-in link. Open it to choose your password (it works once, for 7 days): ${link}`
  return (
    <div className="space-y-3 rounded-2xl bg-field p-3.5">
      <p className="text-foot text-muted">Send this to {name}. It works once, for 7 days. Anyone with the link can set the password, so send it only to them.</p>
      <p className="break-all rounded-xl bg-surface p-2.5 text-foot text-ink">{link}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={BUTTON_SECONDARY}
          onClick={async () => {
            await navigator.clipboard?.writeText(link)
            setCopied(true)
            showBanner('Link copied')
          }}
        >
          <Copy size={16} aria-hidden="true" />
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener" className={BUTTON_SECONDARY}>
          <MessageCircle size={16} aria-hidden="true" />
          WhatsApp
        </a>
      </div>
    </div>
  )
}

/** Adds an employee and shows the link they use to choose a password. Goes in a sheet. */
export function AddMemberForm() {
  const [state, run, pending] = useActionState(addMember, null)
  if (state?.ok) {
    return (
      <div className="px-4 pb-4 pt-1">
        <p className="mb-3 text-sub font-medium text-ink">{state.name} is on the team.</p>
        <LinkBox link={state.link} name={state.name} />
      </div>
    )
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        startTransition(() => run(data))
      }}
      className="grid gap-4 px-4 pb-4 pt-1"
    >
      <Field label="Name">
        <Input name="name" required autoComplete="off" placeholder="Their full name" data-autofocus="" />
      </Field>
      <Field label="Email" hint="They sign in with this.">
        <Input type="email" name="email" required autoComplete="off" autoCapitalize="none" placeholder="name@onezerolabs.in" />
      </Field>
      <Field label="Role" hint="Shown under their name, such as Developer or Design intern.">
        <Input name="job_title" autoComplete="off" placeholder="Developer" />
      </Field>
      {state?.error && <p role="alert" className="text-foot text-late">{state.error}</p>}
      <button type="submit" disabled={pending} className={`${BUTTON_PRIMARY} w-full disabled:opacity-60`}>
        {pending ? 'Adding…' : 'Add and get their link'}
      </button>
      <ActionErrorAlert state={state} title="Couldn’t Add" />
    </form>
  )
}

/** A fresh sign-in link for someone who has not joined yet or forgot their password. Goes in a sheet. */
export function NewLinkForm({ id, name }) {
  const [state, run, pending] = useActionState(newSignInLink, null)
  if (state?.ok) {
    return (
      <div className="px-4 pb-4 pt-1">
        <LinkBox link={state.link} name={state.name} />
      </div>
    )
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        startTransition(() => run(data))
      }}
      className="space-y-3 px-4 pb-4 pt-1"
    >
      <input type="hidden" name="id" value={id} />
      <p className="text-sub text-ink2">
        {name} opens the link and chooses a new password. Any link made before stops working, and their current password keeps working until they choose a new one.
      </p>
      <button type="submit" disabled={pending} className={`${BUTTON_PRIMARY} w-full disabled:opacity-60`}>
        {pending ? 'Making link…' : 'Make a sign-in link'}
      </button>
      <ActionErrorAlert state={state} title="Couldn’t Make a Link" />
    </form>
  )
}
