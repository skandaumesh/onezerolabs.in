import Link from 'next/link'
import { BUTTON_SECONDARY } from '@/components/ui'

export default function TeamNotFound() {
  return (
    <div className="card-surface rounded-card bg-surface p-8 text-center">
      <h1 className="text-title text-ink">Not found</h1>
      <p className="mt-2 text-body text-muted md:text-sub">It may have been deleted, or it isn’t shared with you.</p>
      <Link href="/team" className={`${BUTTON_SECONDARY} mt-5`}>
        Back to My Day
      </Link>
    </div>
  )
}
