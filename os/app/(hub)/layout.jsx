import { cookies } from 'next/headers'
import Image from 'next/image'
import Link from 'next/link'
import { Banners } from '@/components/Banner'
import { AppBridge } from '@/components/AppBridge'
import { PhoneBell, SidebarNav, TabBar } from '@/components/Nav'
import { VoiceAdd } from '@/components/VoiceAdd'
import { requireUser } from '@/lib/auth'
import { avatarUrl } from '@/lib/avatar.mjs'
import { rememberDevice } from '@/lib/devices'
import { countUnread, listUsers } from '@/lib/queries'
import { SIDEBAR_COOKIE, openGroupsFrom } from '@/lib/sidebar.mjs'

// Every page reads the session and live data. Nothing here may be cached or
// prerendered at build time.
export const dynamic = 'force-dynamic'

export default async function HubLayout({ children }) {
  const user = await requireUser()
  const [users, unread, cookieStore] = await Promise.all([listUsers(), countUnread(user.id), cookies(), rememberDevice(user.id)])
  const openGroups = openGroupsFrom(cookieStore.get(SIDEBAR_COOKIE)?.value)

  return (
    <div className="min-h-dvh md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sidebar md:flex">
        {/* The workspace, as SaaS apps show it: a logo tile, the name and what this space is. */}
        <Link href="/" className="row-press m-3 mb-4 flex items-center gap-2.5 rounded-lg p-2 hover:bg-[var(--tint-hover)]">
          {/* The logo is wide (259 by 159), so it is sized by width to leave even room inside the tile. */}
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface ring-1 ring-line">
            <Image src="/logo-print.png" alt="" width={259} height={159} className="logo-mark h-auto w-6" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[0.875rem] font-semibold leading-5 text-ink">OneZeroLabs</span>
            <span className="block truncate text-cap text-muted">Founders workspace</span>
          </span>
        </Link>

        <SidebarNav
          userName={user.name}
          userTitle={user.job_title || 'Founder'}
          userPhoto={avatarUrl(user.id, user.avatar_v)}
          unread={unread}
          openGroups={openGroups}
        />
      </aside>

      {/* The bottom padding lets the last row scroll clear of the tab bar and mic button. */}
      <main className="min-w-0 flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+10rem)] pt-[calc(env(safe-area-inset-top)+0.5rem)] md:px-10 md:pb-24 md:pt-10">
        <div className="mx-auto max-w-5xl">
          <div className="mb-2 flex items-center justify-between md:hidden">
            <Link href="/" aria-label="Overview" className="press flex h-11 w-fit items-center">
              <Image src="/logo-print.png" alt="OneZeroLabs" width={28} height={28} className="logo-mark h-6 w-auto" />
            </Link>
            <PhoneBell unread={unread} />
          </div>

          <div className="page-in">{children}</div>
        </div>
      </main>

      <TabBar />
      <VoiceAdd users={users} meId={user.id} />
      <Banners />
      <AppBridge />
    </div>
  )
}
