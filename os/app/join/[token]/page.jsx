import Image from 'next/image'
import Link from 'next/link'
import { ActionForm, Submit } from '@/components/forms'
import { PasswordInput } from '@/components/PasswordInput'
import { BUTTON_PRIMARY, BUTTON_SECONDARY, Field } from '@/components/ui'
import { acceptInvite } from '@/lib/actions/join'
import { findInvite } from '@/lib/invites'
import { MIN_PASSWORD_LENGTH } from '@/lib/session.mjs'

export const metadata = { title: 'Join the team' }
export const dynamic = 'force-dynamic'

/**
 * An employee's invite link: they choose their own password and land in their
 * workspace. Nobody else ever knows it. A wrong, used or expired link says so
 * and shows nothing about anyone.
 */
export default async function JoinPage({ params }) {
  const { token } = await params
  const invite = await findInvite(token)

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <div className="w-full max-w-sm py-10">
        <Image src="/logo-print.png" alt="" width={48} height={48} className="logo-mark mb-5 h-12 w-auto" />
        {invite ? (
          <>
            <h1 className="text-large-title text-ink">Welcome, {invite.name.split(' ')[0]}</h1>
            <p className="mb-6 mt-1.5 text-body text-muted">
              {invite.joined ? 'Choose a new password for' : 'Choose a password for'} OneZeroLabs Team. You’ll sign in with {invite.email}.
            </p>
            <ActionForm action={acceptInvite} errorTitle="Can’t Set Password" className="card-surface space-y-4 rounded-card bg-surface p-5">
              <input type="hidden" name="token" value={token} />
              <input type="email" name="email" value={invite.email} readOnly hidden autoComplete="username" />
              <Field label="Password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
                <PasswordInput name="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" autoFocus />
              </Field>
              <Field label="Password again">
                <PasswordInput name="again" required autoComplete="new-password" />
              </Field>
              <Submit className={`${BUTTON_PRIMARY} w-full`}>Continue</Submit>
            </ActionForm>
          </>
        ) : (
          <>
            <h1 className="text-large-title text-ink">This link doesn’t work</h1>
            <p className="mb-6 mt-1.5 text-body text-muted">It may have expired or been used already. Ask a founder for a new one.</p>
            <Link href="/login" className={`${BUTTON_SECONDARY} w-full`}>
              Go to sign in
            </Link>
          </>
        )}
      </div>
    </main>
  )
}
