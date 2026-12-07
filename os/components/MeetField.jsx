'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ListChecks, Video } from 'lucide-react'
import { Field, Input } from '@/components/ui'
import { looksLikeMeeting, NEW_MEET } from '@/lib/meet.mjs'

/** Where a Google Meet link is pasted. "New Meet" opens Google Meet to make one. */
export function MeetLinkField({ defaultValue = '', hint = 'Paste the link, or tap New Meet to make one. Leave it empty for a meeting in person.' }) {
  return (
    <Field label="Google Meet link" hint={hint}>
      <div className="flex gap-2">
        <Input
          // A new saved link (tidied by the server) replaces what was typed.
          key={defaultValue ?? ''}
          name="meet_link"
          defaultValue={defaultValue ?? ''}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="meet.google.com/abc-defg-hij"
        />
        <a
          href={NEW_MEET}
          target="_blank"
          rel="noopener noreferrer"
          className="press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-fill px-3 text-sub font-medium text-accent hover:bg-fill-hover md:min-h-10"
        >
          <Video size={17} aria-hidden="true" />
          New Meet
        </a>
      </div>
    </Field>
  )
}

const KINDS = [
  { meeting: false, value: 'task', label: 'Task', icon: ListChecks },
  { meeting: true, value: 'meeting', label: 'Meeting', icon: CalendarDays },
]

/**
 * Task or Meeting, at the top of a task's form, as Event or Reminder is in the
 * iPhone's Calendar. A meeting asks for a Meet link and goes on the Schedules
 * calendar on its date by itself. With `followTitle`, a new task whose name
 * sounds like a meeting turns into one, until either is tapped.
 *
 * Put it after the name field: its parts join the form's own grid, the switch
 * moved to the top and the Meet link under the name. `className` goes on each
 * part, such as col-span-2 in a two-column form.
 */
export function MeetingChoice({ defaultMeeting = false, defaultLink = '', followTitle = false, className = '' }) {
  const ref = useRef(null)
  const chosen = useRef(false)
  const [meeting, setMeeting] = useState(defaultMeeting)
  // Remounts the segments after the form clears, which unticks radio buttons.
  const [round, setRound] = useState(0)

  useEffect(() => {
    const form = ref.current?.closest('form')
    if (!form) return
    const title = form.querySelector('[name=title]')
    const follow = () => {
      if (followTitle && !chosen.current) setMeeting(looksLikeMeeting(title?.value))
    }
    // After "Add task" the form clears for the next one; so does this.
    const cleared = () =>
      setTimeout(() => {
        chosen.current = false
        setMeeting(defaultMeeting)
        setRound((n) => n + 1)
      })
    title?.addEventListener('input', follow)
    form.addEventListener('reset', cleared)
    return () => {
      title?.removeEventListener('input', follow)
      form.removeEventListener('reset', cleared)
    }
  }, [defaultMeeting, followTitle])

  return (
    <div ref={ref} className="contents">
      <div key={round} role="radiogroup" aria-label="Task or meeting" className={`-order-1 grid grid-cols-2 gap-0.5 rounded-[0.9rem] bg-fill p-0.5 ${className}`}>
        {KINDS.map(({ meeting: value, value: name, label, icon: Icon }) => (
          <label
            key={name}
            className={`press flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl text-sub has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
              meeting === value ? 'bg-thumb font-medium text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-ink2'
            }`}
          >
            <input
              type="radio"
              name="kind"
              value={name}
              checked={meeting === value}
              onChange={() => {
                chosen.current = true
                setMeeting(value)
              }}
              className="sr-only"
            />
            <Icon size={15} aria-hidden="true" />
            {label}
          </label>
        ))}
      </div>
      {meeting && (
        <div className={className}>
          <MeetLinkField defaultValue={defaultLink} />
          <p className="mt-2 flex items-center gap-1.5 text-foot text-muted">
            <CalendarDays size={13} aria-hidden="true" className="shrink-0" />
            It goes on the Schedules calendar on its date.
          </p>
        </div>
      )}
    </div>
  )
}

/** A Join button for a meeting with a Meet link. In the Android app it opens the Meet app. */
export function JoinMeet({ link, compact = false }) {
  if (!link) return null
  if (compact) {
    return (
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="press relative z-10 inline-flex items-center gap-1 rounded-full bg-good-soft px-2 py-0.5 text-cap font-semibold text-good"
      >
        <Video size={12} aria-hidden="true" />
        Join
      </a>
    )
  }
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-good px-5 text-body font-semibold text-white md:min-h-10 md:text-sub"
    >
      <Video size={18} aria-hidden="true" />
      Join Google Meet
    </a>
  )
}
