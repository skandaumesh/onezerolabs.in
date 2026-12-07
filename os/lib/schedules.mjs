/**
 * Schedules: the founders' calendar of everything. Pure functions, used on the
 * server and in the browser: the days a repeating schedule falls on, what the
 * calendar shows (schedules, and meetings from Tasks), reminders, and who hears
 * about a new schedule.
 */

import { addDays, daysBetween, formatTime } from './dates.mjs'
import { istMoment, MORNING, numberFor } from './reminders.mjs'

/** How long before a timed schedule the phone reminds. */
export const LEAD_MINUTES = 15

const pad = (n) => String(n).padStart(2, '0')
const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/**
 * The days from `from` to `to` that a schedule falls on. One that repeats every
 * month or year keeps its day of the month, and skips a month without it (the
 * 31st, 29 February), as phone calendars do.
 */
export const occurrences = (schedule, from, to) => {
  const start = schedule.starts_on
  const last = schedule.repeat_until && schedule.repeat_until < to ? schedule.repeat_until : to
  if (start > last) return []
  const repeats = schedule.repeats ?? 'none'
  if (repeats === 'none') return start >= from ? [start] : []

  const days = []
  if (repeats === 'daily' || repeats === 'weekly') {
    const step = repeats === 'daily' ? 1 : 7
    const behind = daysBetween(start, from)
    for (let day = behind > 0 ? addDays(start, Math.ceil(behind / step) * step) : start; day <= last; day = addDays(day, step)) days.push(day)
    return days
  }

  const step = repeats === 'monthly' ? 1 : 12
  const [y0, m0, d0] = start.split('-').map(Number)
  const [fy, fm] = from.split('-').map(Number)
  // Start near `from` instead of walking month by month from years ago.
  for (let k = Math.max(0, Math.floor((fy * 12 + fm - (y0 * 12 + m0)) / step)); ; k++) {
    const total = y0 * 12 + (m0 - 1) + k * step
    const year = Math.floor(total / 12)
    const month = (total % 12) + 1
    if (`${year}-${pad(month)}-01` > last) break
    if (d0 > daysInMonth(year, month)) continue
    const day = `${year}-${pad(month)}-${pad(d0)}`
    if (day >= from && day <= last) days.push(day)
  }
  return days
}

/** All-day first, then by start time, then by name. */
const byWhen = (a, b) => a.day.localeCompare(b.day) || (a.start ?? '').localeCompare(b.start ?? '') || a.title.localeCompare(b.title)

/**
 * What the calendar shows from `from` to `to`: every schedule on each day it
 * falls, and each meeting from Tasks on its date, in the order of the day.
 */
export const calendarItems = ({ schedules = [], meetings = [], from, to }) => {
  const items = []
  for (const s of schedules) {
    for (const day of occurrences(s, from, to)) {
      items.push({
        key: `schedule:${s.id}:${day}`,
        kind: 'schedule',
        id: s.id,
        href: `/schedules/${s.id}?on=${day}`,
        day,
        title: s.title,
        start: s.start_time ?? null,
        end: s.end_time ?? null,
        place: s.place ?? null,
        meetLink: s.meet_link ?? null,
        who: s.owner_name ?? null,
        repeats: s.repeats ?? 'none',
        done: false,
      })
    }
  }
  for (const t of meetings) {
    if (!t.due_date || t.due_date < from || t.due_date > to) continue
    items.push({
      key: `meeting:${t.id}`,
      kind: 'meeting',
      id: t.id,
      href: `/tasks/${t.id}`,
      day: t.due_date,
      title: t.title,
      start: t.due_time ?? null,
      end: null,
      place: [t.company_name, t.project_name].filter(Boolean).join(' · ') || null,
      meetLink: t.meet_link ?? null,
      who: t.assignee_name ?? null,
      repeats: t.recurrence ?? 'none',
      done: Boolean(t.done_at),
    })
  }
  return items.sort(byWhen)
}

/** '16:00' -> '4 pm', '16:30' -> '4:30 pm': short enough for a calendar square. */
export const shortTime = (time) => formatTime(time).replace(':00 ', ' ')

/** When it is on the day: "All day", "4:00 pm", or "4:00 pm – 5:30 pm". */
export const timeRange = (start, end) => (!start ? 'All day' : end ? `${formatTime(start)} – ${formatTime(end)}` : formatTime(start))

/** 'Monday 7 December', with the year when it is not this one. */
export const longDay = (day, today) => {
  const date = new Date(`${day}T00:00:00Z`)
  const options = { day: 'numeric', month: 'long', timeZone: 'UTC' }
  if (day.slice(0, 4) !== today.slice(0, 4)) options.year = 'numeric'
  // Built in two parts: with a year, Intl would put a comma after the weekday.
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(date)
  return `${weekday} ${new Intl.DateTimeFormat('en-GB', options).format(date)}`
}

/** A day's heading: "Today", "Tomorrow" or "Yesterday" before the date when it is one of those. */
export const dayHeading = (day, today) => {
  const near = { [-1]: 'Yesterday', 0: 'Today', 1: 'Tomorrow' }[daysBetween(today, day)]
  return near ? `${near} · ${longDay(day, today)}` : longDay(day, today)
}

/** Has it finished? An all-day one lasts until the day is over. */
export const isOver = (item, today, minutesNow) => {
  if (item.day !== today) return item.day < today
  const until = item.end ?? item.start
  if (!until) return false
  const [h, m] = until.split(':').map(Number)
  return h * 60 + m < minutesNow
}

/** Whose schedule it is: its founder, both, or, when it is nobody's, whoever added it. */
export const isFor = (schedule, userId) =>
  schedule.for_both || schedule.owner_id === userId || (!schedule.owner_id && schedule.created_by === userId)

/**
 * Reminders for one founder's schedules from `from` to `to`: 15 minutes before
 * each timed one starts, and at 9 in the morning for one that takes all day.
 */
export const scheduleRemindersFor = (schedules, userId, nowMs, from, to) =>
  schedules
    .filter((s) => isFor(s, userId))
    .flatMap((s) =>
      occurrences(s, from, to).map((day) => {
        const at = s.start_time ? istMoment(day, s.start_time) - LEAD_MINUTES * 60000 : istMoment(day, MORNING)
        const when = s.start_time ? `In ${LEAD_MINUTES} min, ${timeRange(s.start_time, s.end_time)}` : 'Today'
        const where = [s.place, s.meet_link ? 'Google Meet' : null].filter(Boolean).join(' · ')
        return {
          id: numberFor(`schedule:${s.id}@${at}`),
          at,
          title: s.title,
          body: where ? `${when} · ${where}` : when,
          url: `/schedules/${s.id}?on=${day}`,
        }
      })
    )
    .filter((r) => r.at > nowMs)
    .sort((a, b) => a.at - b.at)

/**
 * Who hears about a schedule that was added or changed: a founder newly put on
 * it, never the one who did it, so editing its notes pings nobody again.
 */
export const scheduleNotices = ({ actor, schedule, before = null, users }) => {
  const people = (s) => (!s ? [] : s.for_both ? users.map((u) => u.id) : s.owner_id ? [s.owner_id] : [])
  const had = new Set(people(before))
  const title = schedule.for_both ? `${actor.name} added a schedule for you both` : `${actor.name} added to your schedule`
  return people(schedule)
    .filter((id) => id !== actor.id && !had.has(id))
    .map((userId) => ({ userId, kind: 'schedule', title, url: `/schedules/${schedule.id}` }))
}
