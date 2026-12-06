import { LogOut } from 'lucide-react'
import { ActionForm, ConfirmSubmit, Submit } from '@/components/forms'
import { PasswordInput } from '@/components/PasswordInput'
import { ProfilePhoto } from '@/components/ProfilePhoto'
import { ThemeSwitch } from '@/components/ThemeSwitch'
import { BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY, Card, Field, Input, PageHeader } from '@/components/ui'
import { signOut } from '@/lib/actions/auth'
import { changeMyPassword, removeMyPhoto, setMyPhoto, updateMyName } from '@/lib/actions/team'
import { requireMember } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { MIN_PASSWORD_LENGTH } from '@/lib/session.mjs'

export const metadata = { title: 'Profile' }

/** Their photo, name and password, and signing out. */
export default async function TeamProfilePage() {
  const user = await requireMember()

  return (
    <div className="max-w-2xl">
      <PageHeader back={{ href: '/team', label: 'My Day' }} title="Profile" />

      <div className="space-y-4">
        <Card>
          <div className="p-4">
            <ProfilePhoto name={user.name} photo={avatarUrl(user.id, user.avatar_v)} setAction={setMyPhoto} removeAction={removeMyPhoto}>
              <div className="break-words text-headline text-ink">{user.name}</div>
              {user.job_title && <div className="break-words text-body text-ink2 md:text-sub">{user.job_title}</div>}
              <div className="break-all text-body text-muted md:text-sub">{user.email}</div>
            </ProfilePhoto>
          </div>
        </Card>

        <Card title="Appearance">
          <div className="px-4 pb-4 pt-1">
            <ThemeSwitch />
          </div>
        </Card>

        <Card title="Your name">
          <ActionForm action={updateMyName} success="Saved" className="flex flex-wrap items-start gap-2 px-4 pb-4 pt-1">
            <div className="min-w-40 flex-1">
              <Input name="name" required aria-label="Your name" defaultValue={user.name} autoComplete="name" />
            </div>
            <Submit className={BUTTON_SECONDARY}>Save</Submit>
          </ActionForm>
        </Card>

        <Card title="Password">
          <ActionForm action={changeMyPassword} reset success="Password changed" className="grid gap-3.5 px-4 pb-4 pt-1">
            <Field label="Current password">
              <PasswordInput name="current" required autoComplete="current-password" />
            </Field>
            <Field label="New password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}>
              <PasswordInput name="next" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" />
            </Field>
            <Field label="New password again">
              <PasswordInput name="again" required autoComplete="new-password" />
            </Field>
            <div>
              <Submit className={`${BUTTON_PRIMARY} w-full sm:w-auto`}>Change password</Submit>
            </div>
          </ActionForm>
        </Card>

        <form action={signOut}>
          <ConfirmSubmit title="Sign Out?" message="You’ll need your password to sign back in." confirm="Sign Out" className={`${BUTTON_DANGER} w-full`}>
            <LogOut size={17} aria-hidden="true" />
            Sign out
          </ConfirmSubmit>
        </form>
      </div>
    </div>
  )
}
