'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, Files, FolderKanban, ListChecks, NotebookPen, Sun, Target } from 'lucide-react'
import { motion, MotionConfig } from 'motion/react'
import { Avatar } from '@/components/ui'

// The team workspace: an employee's own work. The same look as the OS, with
// only what is theirs.
const ITEMS = [
  { href: '/team', label: 'My Day', icon: Sun },
  { href: '/team/tasks', label: 'Tasks', icon: ListChecks },
  { href: '/team/goals', label: 'Goals', icon: Target },
  { href: '/team/projects', label: 'Projects', icon: FolderKanban },
  // On a phone, Docs is also the tab for Files: the two switch at the top of the page.
  { href: '/team/docs', label: 'Docs', icon: NotebookPen, also: '/team/files' },
]
// Only in the sidebar on a computer, which has room for it.
const FILES = { href: '/team/files', label: 'Files', icon: Files }
const NOTIFICATIONS = { href: '/team/notifications', label: 'Notifications', icon: Bell }
const PROFILE = '/team/profile'

const isCurrent = (href, pathname) => (href === '/team' ? pathname === '/team' : pathname.startsWith(href))

/** The tapped item lights up at once, before the page arrives. `also` lights an item for a second place too. */
function useActiveItem(also = {}) {
  const pathname = usePathname()
  const [pending, setPending] = useState(null)
  useEffect(() => setPending(null), [pathname])
  const current = (href) => isCurrent(href, pathname) || Boolean(also[href] && pathname.startsWith(also[href]))
  return {
    isActive: (href) => (pending ? pending === href || also[href] === pending : current(href)),
    onNavigate: (href) => !current(href) && setPending(href),
  }
}

const TAB_ALSO = Object.fromEntries(ITEMS.filter((i) => i.also).map((i) => [i.href, i.also]))

export function TeamSidebar({ userName, userPhoto = null, jobTitle = null, unread = 0 }) {
  const { isActive, onNavigate } = useActiveItem()
  const profileActive = isActive(PROFILE)
  return (
    <MotionConfig reducedMotion="user">
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-0.5 px-3 pb-3">
        {[ITEMS[0], NOTIFICATIONS, ...ITEMS.slice(1), FILES].map(({ href, label, icon: Icon }) => {
          const active = isActive(href)
          return (
            <Link
              key={href}
              href={href}
              onClick={() => onNavigate(href)}
              aria-current={active ? 'page' : undefined}
              className={`press relative flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sub ${active ? 'font-medium text-ink' : 'text-ink2'}`}
            >
              {active && (
                <motion.span
                  layoutId="team-sidebar-selection"
                  transition={{ type: 'spring', visualDuration: 0.35, bounce: 0 }}
                  className="absolute inset-0 rounded-xl bg-thumb shadow-[0_1px_3px_rgba(0,0,0,0.1)]"
                />
              )}
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" className={`relative ${active ? 'text-accent' : ''}`} />
              <span className="relative">{label}</span>
              {href === NOTIFICATIONS.href && unread > 0 && (
                <span className="relative ml-auto min-w-5 rounded-full bg-late px-1.5 text-center text-cap font-semibold leading-5 text-white tabular-nums">
                  {unread}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </Link>
          )
        })}

        <Link
          href={PROFILE}
          onClick={() => onNavigate(PROFILE)}
          aria-label={`${userName}, Profile`}
          aria-current={profileActive ? 'page' : undefined}
          className={`press relative mt-auto flex min-h-12 items-center gap-2.5 rounded-xl px-2 text-sub ${profileActive ? 'font-medium text-ink' : 'text-ink2'}`}
        >
          {profileActive && <span className="absolute inset-0 rounded-xl bg-thumb shadow-[0_1px_3px_rgba(0,0,0,0.1)]" />}
          <span className="relative">
            <Avatar name={userName} photo={userPhoto} />
          </span>
          <span className="relative min-w-0">
            <span className="block truncate">{userName}</span>
            {jobTitle && <span className="block truncate text-foot text-muted">{jobTitle}</span>}
          </span>
        </Link>
      </nav>
    </MotionConfig>
  )
}

/** The phone's tab bar: five tabs, as in the OS. */
export function TeamTabBar() {
  const { isActive, onNavigate } = useActiveItem(TAB_ALSO)
  return (
    <MotionConfig reducedMotion="user">
      <nav
        aria-label="Main"
        className="glass dock fixed inset-x-3 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-30 mx-auto grid max-w-[28rem] grid-cols-5 gap-0.5 rounded-[1.9rem] p-1.5 md:hidden"
      >
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href)
          return (
            <Link
              key={href}
              href={href}
              onClick={() => onNavigate(href)}
              aria-current={active ? 'page' : undefined}
              className={`press relative flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 text-tab font-medium ${active ? 'text-accent' : 'text-muted'}`}
            >
              {active && (
                <motion.span
                  layoutId="team-tab-selection"
                  transition={{ type: 'spring', visualDuration: 0.35, bounce: 0 }}
                  className="absolute inset-0 rounded-[1.5rem] bg-[var(--tab-selected)]"
                />
              )}
              <Icon size={22} strokeWidth={active ? 2 : 1.75} aria-hidden="true" className="relative" />
              <span className="relative">{label}</span>
            </Link>
          )
        })}
      </nav>
    </MotionConfig>
  )
}

/** The phone's top right: the bell with its count, and your photo for your profile. */
export function TeamPhoneTop({ unread = 0, userName, userPhoto = null }) {
  const pathname = usePathname()
  return (
    <span className="flex items-center md:hidden">
      {pathname !== NOTIFICATIONS.href && (
        <Link
          href={NOTIFICATIONS.href}
          aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          className="press relative flex h-11 w-11 items-center justify-center rounded-full text-ink"
        >
          <Bell size={22} strokeWidth={1.75} aria-hidden="true" />
          {unread > 0 && (
            <span aria-hidden="true" className="absolute right-1 top-1 min-w-[1.125rem] rounded-full bg-late px-1 text-center text-[0.6875rem] font-semibold leading-[1.125rem] text-white tabular-nums">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>
      )}
      <Link href={PROFILE} aria-label={`${userName}, Profile`} className="press -mr-1.5 flex h-11 w-11 items-center justify-center rounded-full">
        <Avatar name={userName} photo={userPhoto} />
      </Link>
    </span>
  )
}
