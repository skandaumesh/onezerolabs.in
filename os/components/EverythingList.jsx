'use client'

import Link from 'next/link'
import { CalendarDays, ChevronRight, Clapperboard, Files, Images, IndianRupee, Landmark, NotebookPen, ReceiptText, Target, UsersRound } from 'lucide-react'
import { useSheet } from '@/components/Sheet'

// Icons by name: a server page can't hand a component to the browser.
const ICONS = { CalendarDays, Clapperboard, Files, Images, IndianRupee, Landmark, NotebookPen, ReceiptText, Target, UsersRound }

/**
 * Every part of the OS, in the Everything sheet on Overview, grouped like the
 * iPhone's Settings: a coloured icon, the name, how it stands, and an arrow.
 * Tapping one closes the sheet as the page opens.
 */
export function EverythingList({ groups }) {
  const sheet = useSheet()
  return (
    <div className="space-y-5 px-4 pb-5 pt-1">
      {groups.map((group) => (
        <section key={group.title}>
          <h3 className="mb-1.5 px-4 text-foot font-medium uppercase tracking-wide text-muted">{group.title}</h3>
          <ul className="rows overflow-hidden rounded-card bg-field" style={{ '--rows-inset': '3.625rem' }}>
            {group.items.map((item) => {
              const Icon = ICONS[item.icon]
              return (
                <li key={item.href}>
                  <Link href={item.href} onClick={() => sheet?.close()} className="row-press flex min-h-14 items-center gap-3 px-4 py-2.5">
                    <span aria-hidden="true" className="flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-[0.5rem] text-white" style={{ background: item.color }}>
                      <Icon size={18} strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-body text-ink md:text-sub">{item.title}</span>
                      {item.detail && <span className="block truncate text-foot text-muted">{item.detail}</span>}
                    </span>
                    <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-muted" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
