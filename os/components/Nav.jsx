'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, BriefcaseBusiness, CalendarDays, ChevronRight, CircleUser, Clapperboard, Files, FolderKanban, FolderOpen, Images, IndianRupee, Landmark, LayoutDashboard, ListChecks, Megaphone, NotebookPen, ReceiptText, Target, Users, UsersRound, Wallet } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { Avatar } from '@/components/ui'
import { sidebarCookieFor } from '@/lib/sidebar.mjs'

const OVERVIEW = { href: '/', label: 'Overview', icon: LayoutDashboard }
const CLIENTS = { href: '/clients', label: 'Clients & CRM', short: 'Clients', icon: Users }
const PROJECTS = { href: '/projects', label: 'Projects', icon: FolderKanban }
const TASKS = { href: '/tasks', label: 'Tasks', icon: ListChecks }
// The phone's tabs, with Profile after them.
const ITEMS = [OVERVIEW, CLIENTS, PROJECTS, TASKS]

// In the desktop sidebar. Phones keep to five tabs, so there they open from Overview.
// Everything on the founders' days, with meetings from Tasks.
const SCHEDULES = { href: '/schedules', label: 'Schedules', icon: CalendarDays }
const GOALS = { href: '/goals', label: 'Goals', icon: Target }
// The employees, and what each is working on.
const TEAM = { href: '/people', label: 'Team', icon: UsersRound }
const NOTIFICATIONS = { href: '/notifications', label: 'Notifications', icon: Bell }
const REVENUE = { href: '/revenue', label: 'Revenue', icon: IndianRupee }
const INVOICES = { href: '/invoices', label: 'Invoices', icon: ReceiptText }
const BANK = { href: '/bank', label: 'Bank', icon: Landmark }
const DOCUMENTS = { href: '/documents', label: 'Documents', icon: Files }
// Written together, live, with whoever is invited.
const DOCS = { href: '/docs', label: 'Docs', icon: NotebookPen }
const EVENTS = { href: '/events', label: 'Events', icon: Images }
const CONTENT = { href: '/content', label: 'Content', icon: Clapperboard }

// Its own tab on phones. On desktop it sits at the foot of the sidebar, as the signed-in person.
const PROFILE = { href: '/profile', label: 'Profile', icon: CircleUser }

// The sidebar, laid out like a SaaS dashboard. Related pages sit as sub-tabs
// under one tab that opens and closes, so the list stays short.
const GROUPS = [
  { id: 'work', label: 'Work', icon: BriefcaseBusiness, items: [PROJECTS, TASKS, SCHEDULES, GOALS] },
  { id: 'money', label: 'Finance', icon: Wallet, items: [REVENUE, INVOICES, BANK] },
  { id: 'files', label: 'Files', icon: FolderOpen, items: [DOCS, DOCUMENTS] },
  { id: 'marketing', label: 'Marketing', icon: Megaphone, items: [CONTENT, EVENTS] },
]
const SIDEBAR = [OVERVIEW, NOTIFICATIONS, CLIENTS, ...GROUPS, TEAM]

const isCurrent = (href, pathname) => (href === '/' ? pathname === '/' : pathname.startsWith(href))

/**
 * The tapped item lights up at once. Waiting for the route would leave the tab
 * looking dead until the server answers.
 */
function useActiveItem(alsoCurrentOn = {}) {
  const pathname = usePathname()
  const [pending, setPending] = useState(null)

  useEffect(() => setPending(null), [pathname])

  const current = (href) => isCurrent(href, pathname) || (alsoCurrentOn[href] ?? []).some((path) => pathname.startsWith(path))
  const onNavigate = (href) => {
    if (!isCurrent(href, pathname)) setPending(href)
  }
  return { isActive: (href) => (pending ? pending === href : current(href)), onNavigate }
}

/**
 * The current row's white pill. It is one shared element, so switching tabs
 * slides it from the old row to the new one.
 */
function SidebarSelection() {
  return (
    <motion.span
      layoutId="sidebar-selection"
      transition={{ type: 'spring', visualDuration: 0.35, bounce: 0 }}
      className="absolute inset-0 rounded-lg bg-thumb shadow-[0_1px_3px_rgba(0,0,0,0.1)]"
    />
  )
}

// A faint tint follows the pointer over rows that are not current.
const HOVER = 'hover:bg-[var(--tint-hover)]'
const ROW = 'press relative flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[0.875rem] leading-5'

function RowIcon({ icon: Icon, lit }) {
  return <Icon size={16} strokeWidth={1.9} aria-hidden="true" className={`relative shrink-0 ${lit ? 'text-accent' : ''}`} />
}

function SidebarLink({ item, active, onNavigate, badge = 0 }) {
  const { href, label, icon } = item
  return (
    <Link
      href={href}
      onClick={() => onNavigate(href)}
      aria-current={active ? 'page' : undefined}
      className={`${ROW} ${active ? 'font-medium text-ink' : `${HOVER} text-ink2`}`}
    >
      {active && <SidebarSelection />}
      <RowIcon icon={icon} lit={active} />
      <span className="relative truncate">{label}</span>
      {badge > 0 && (
        <span className="relative ml-auto min-w-5 rounded-full bg-late px-1.5 text-center text-cap font-semibold leading-5 text-white tabular-nums">
          {badge}
          <span className="sr-only"> unread</span>
        </span>
      )}
    </Link>
  )
}

/** A sub-tab: text only, indented beside the group's guide line. */
function SidebarSubLink({ item, active, onNavigate }) {
  const { href, label } = item
  return (
    <Link
      href={href}
      onClick={() => onNavigate(href)}
      aria-current={active ? 'page' : undefined}
      className={`${ROW} ${active ? 'font-medium text-ink' : `${HOVER} text-ink2`}`}
    >
      {active && <SidebarSelection />}
      <span className="relative truncate">{label}</span>
    </Link>
  )
}

/**
 * A tab that opens to show its sub-tabs. Closed over the page you are on, the
 * tab itself takes the pill, so you still see where you are.
 */
function SidebarGroup({ group, open, onToggle, isActive, onNavigate }) {
  const { id, label, icon, items } = group
  const holdsActive = items.some((item) => isActive(item.href))
  const lit = holdsActive && !open
  const listId = `sidebar-group-${id}`
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={listId}
        className={`${ROW} ${lit ? 'font-medium text-ink' : `${HOVER} ${holdsActive ? 'font-medium text-ink' : 'text-ink2'}`}`}
      >
        {lit && <SidebarSelection />}
        <RowIcon icon={icon} lit={lit} />
        <span className="relative truncate">{label}</span>
        <ChevronRight
          size={14}
          strokeWidth={2.25}
          aria-hidden="true"
          className={`relative ml-auto shrink-0 text-muted transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="sub"
            // Clipped only while it opens or closes; once open, the pill and its shadow show in full as it slides in.
            initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
            animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
            exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
            transition={{ type: 'spring', visualDuration: 0.28, bounce: 0 }}
          >
            {/* The guide line runs down from the middle of the tab's icon. */}
            <ul id={listId} className="ml-[1.125rem] mt-px flex flex-col gap-px border-l border-line py-0.5 pl-2">
              {items.map((item) => (
                <li key={item.href}>
                  <SidebarSubLink item={item} active={isActive(item.href)} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

const groupHolding = (pathname) => GROUPS.find((group) => group.items.some((item) => isCurrent(item.href, pathname)))?.id ?? null

/**
 * Open tabs start from the cookie the server read, plus the one holding this page.
 * Going to a page inside a closed tab opens it; what you open or close yourself is remembered.
 */
function useOpenGroups(initiallyOpen) {
  const pathname = usePathname()
  const here = groupHolding(pathname)
  const [open, setOpen] = useState(() => new Set([...initiallyOpen, ...(here ? [here] : [])]))
  const [lastHere, setLastHere] = useState(here)

  // Adjusted while rendering, as React suggests, rather than in an effect a frame later.
  if (here !== lastHere) {
    setLastHere(here)
    if (here && !open.has(here)) setOpen(new Set([...open, here]))
  }

  const toggle = (id) => {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setOpen(next)
    document.cookie = sidebarCookieFor([...next])
  }
  return { isOpen: (id) => open.has(id), toggle }
}

export function SidebarNav({ userName, userTitle = '', userPhoto = null, unread = 0, openGroups = [] }) {
  const { isActive, onNavigate } = useActiveItem()
  const { isOpen, toggle } = useOpenGroups(openGroups)
  const profileActive = isActive(PROFILE.href)
  return (
    <MotionConfig reducedMotion="user">
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <ul className="flex flex-col gap-px">
          {SIDEBAR.map((entry) =>
            entry.items ? (
              <SidebarGroup
                key={entry.id}
                group={entry}
                open={isOpen(entry.id)}
                onToggle={() => toggle(entry.id)}
                isActive={isActive}
                onNavigate={onNavigate}
              />
            ) : (
              <li key={entry.href}>
                <SidebarLink
                  item={entry}
                  active={isActive(entry.href)}
                  onNavigate={onNavigate}
                  badge={entry.href === NOTIFICATIONS.href ? unread : 0}
                />
              </li>
            ),
          )}
        </ul>
      </nav>

      {/* The signed-in person, as the account card at the foot. */}
      <div className="border-t border-line p-3">
        <Link
          href={PROFILE.href}
          onClick={() => onNavigate(PROFILE.href)}
          aria-label={`${userName}, ${PROFILE.label}`}
          aria-current={profileActive ? 'page' : undefined}
          className={`press relative flex items-center gap-2.5 rounded-lg p-2 ${profileActive ? '' : HOVER}`}
        >
          {profileActive && <SidebarSelection />}
          <span className="relative">
            <Avatar name={userName} photo={userPhoto} />
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="block truncate text-[0.875rem] font-medium leading-5 text-ink">{userName}</span>
            {userTitle && <span className="block truncate text-cap text-muted">{userTitle}</span>}
          </span>
        </Link>
      </div>
    </MotionConfig>
  )
}

/** The phone's tab bar: a floating glass bar with the page scrolling under it. */
export function TabBar() {
  // Revenue and Invoices open from Overview on phones, so that tab stays lit on them.
  const { isActive, onNavigate } = useActiveItem({ '/': [NOTIFICATIONS.href, SCHEDULES.href, GOALS.href, TEAM.href, CONTENT.href, REVENUE.href, INVOICES.href, BANK.href, DOCUMENTS.href, EVENTS.href] })
  return (
    <MotionConfig reducedMotion="user">
      <nav
        aria-label="Main"
        className="glass dock fixed inset-x-3 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-30 mx-auto grid max-w-[28rem] grid-cols-5 gap-0.5 rounded-[1.9rem] p-1.5 md:hidden"
      >
        {[...ITEMS, PROFILE].map(({ href, label, short, icon: Icon }) => {
          const active = isActive(href)
          return (
            <Link
              key={href}
              href={href}
              onClick={() => onNavigate(href)}
              aria-current={active ? 'page' : undefined}
              className={`press relative flex min-h-[3.25rem] flex-col items-center justify-center gap-0.5 text-tab font-medium ${
                active ? 'text-accent' : 'text-muted'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="tab-selection"
                  transition={{ type: 'spring', visualDuration: 0.35, bounce: 0 }}
                  className="absolute inset-0 rounded-[1.5rem] bg-[var(--tab-selected)]"
                />
              )}
              <Icon size={22} strokeWidth={active ? 2 : 1.75} aria-hidden="true" className="relative" />
              <span className="relative">{short ?? label}</span>
            </Link>
          )
        })}
      </nav>
    </MotionConfig>
  )
}

/** The phone's bell, beside the logo, with the unread count. */
export function PhoneBell({ unread = 0 }) {
  const pathname = usePathname()
  if (pathname === NOTIFICATIONS.href) return null
  return (
    <Link
      href={NOTIFICATIONS.href}
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      className="press relative -mr-2 flex h-11 w-11 items-center justify-center rounded-full text-ink md:hidden"
    >
      <Bell size={22} strokeWidth={1.75} aria-hidden="true" />
      {unread > 0 && (
        <span aria-hidden="true" className="absolute right-1 top-1 min-w-[1.125rem] rounded-full bg-late px-1 text-center text-[0.6875rem] font-semibold leading-[1.125rem] text-white tabular-nums">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  )
}
