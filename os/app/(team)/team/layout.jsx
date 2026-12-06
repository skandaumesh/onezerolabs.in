import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AppBridge } from '@/components/AppBridge'
import { Banners } from '@/components/Banner'
import { TeamPhoneTop, TeamSidebar, TeamTabBar } from '@/components/TeamNav'
import { isFounder, requireMember } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { rememberDevice } from '@/lib/devices'
import { countUnread } from '@/lib/queries'

// Every page reads the session and live data. Nothing here may be cached.
export const dynamic = 'force-dynamic'
export const metadata = { title: { template: '%s · OneZeroLabs Team', default: 'OneZeroLabs Team' } }

/**
 * The team workspace: an employee's own tasks, goals, projects and documents.
 * Founders run the team from the OS, so they are sent there.
 */
export default async function TeamLayout({ children }) {
  const user = await requireMember()
  if (isFounder(user)) redirect('/people')
  const [unread] = await Promise.all([countUnread(user.id), rememberDevice(user.id)])
  const photo = avatarUrl(user.id, user.avatar_v)

  return (
    <div className="min-h-dvh md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-sidebar md:flex">
        <Link href="/team" className="press flex items-center gap-2.5 px-6 py-5">
          <Image src="/logo-print.png" alt="" width={28} height={28} className="logo-mark h-7 w-auto" />
          <span className="text-headline text-ink">OneZeroLabs Team</span>
        </Link>
        <TeamSidebar userName={user.name} userPhoto={photo} jobTitle={user.job_title} unread={unread} />
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+8rem)] pt-[calc(env(safe-area-inset-top)+0.5rem)] md:px-10 md:pb-24 md:pt-10">
        <div className="mx-auto max-w-5xl">
          <div className="mb-2 flex items-center justify-between md:hidden">
            <Link href="/team" aria-label="My Day" className="press flex h-11 w-fit items-center">
              <Image src="/logo-print.png" alt="OneZeroLabs" width={28} height={28} className="logo-mark h-6 w-auto" />
            </Link>
            <TeamPhoneTop unread={unread} userName={user.name} userPhoto={photo} />
          </div>
          <div className="page-in">{children}</div>
        </div>
      </main>

      <TeamTabBar />
      <Banners />
      <AppBridge />
    </div>
  )
}
