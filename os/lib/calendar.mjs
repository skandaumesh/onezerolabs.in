/**
 * A month on a calendar, Monday first. Pure functions on 'YYYY-MM' and
 * 'YYYY-MM-DD' strings, so nothing passes through a timezone. Used by Content
 * and Schedules.
 */

import { addDays } from './dates.mjs'

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const isMonth = (ym) => /^\d{4}-(0[1-9]|1[0-2])$/.test(ym ?? '')

/** The month asked for in the address, or the one holding `today`. */
export const monthFrom = (ym, today) => (isMonth(ym) ? ym : today.slice(0, 7))

/** '2026-12' -> 'December 2026'. */
export const monthName = (ym) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`))

/** The month `n` months after `ym`; `n` may be negative. */
export const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** The month as weeks of seven days, Monday first, padded with the days around it. */
export const monthGrid = (ym) => {
  const first = `${ym}-01`
  const weekday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  let day = addDays(first, -weekday)
  const weeks = []
  do {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)))
    day = addDays(day, 7)
  } while (day.slice(0, 7) === ym)
  return weeks
}

/** The first and last day the month's grid shows, padding included. */
export const gridRange = (ym) => {
  const weeks = monthGrid(ym)
  return { from: weeks[0][0], to: weeks.at(-1)[6] }
}
