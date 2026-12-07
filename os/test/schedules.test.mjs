import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { gridRange, monthFrom, monthGrid, shiftMonth } from '../lib/calendar.mjs'
import { migrations } from '../lib/migrations.mjs'
import { istMoment } from '../lib/reminders.mjs'
import { calendarItems, dayHeading, isOver, occurrences, scheduleNotices, scheduleRemindersFor, shortTime, timeRange } from '../lib/schedules.mjs'

const one = (fields) => ({ id: 'sch-1', title: 'Site visit', starts_on: '2026-12-08', start_time: null, end_time: null, repeats: 'none', repeat_until: null, owner_id: 's', for_both: false, created_by: 's', ...fields })

describe('the month on the calendar', () => {
  test('weeks start on Monday and cover the whole month', () => {
    const weeks = monthGrid('2026-12')
    assert.equal(weeks[0][0], '2026-11-30') // 1 December 2026 is a Tuesday
    assert.equal(weeks.at(-1)[6], '2027-01-03')
    assert.deepEqual(gridRange('2026-12'), { from: '2026-11-30', to: '2027-01-03' })
  })

  test('months move across years, and a bad month in the address falls back to today’s', () => {
    assert.equal(shiftMonth('2026-12', 1), '2027-01')
    assert.equal(shiftMonth('2026-01', -1), '2025-12')
    assert.equal(monthFrom('2026-13', '2026-12-07'), '2026-12')
    assert.equal(monthFrom('2027-02', '2026-12-07'), '2027-02')
  })
})

describe('the days a schedule falls on', () => {
  test('a one-off is on its own day only', () => {
    assert.deepEqual(occurrences(one({}), '2026-12-01', '2026-12-31'), ['2026-12-08'])
    assert.deepEqual(occurrences(one({}), '2026-12-09', '2026-12-31'), [])
  })

  test('a weekly one lands on the same weekday, and stops on its last day', () => {
    const weekly = one({ repeats: 'weekly', repeat_until: '2026-12-29' })
    assert.deepEqual(occurrences(weekly, '2026-12-10', '2027-01-31'), ['2026-12-15', '2026-12-22', '2026-12-29'])
  })

  test('a daily one starts at the window when it began long before', () => {
    assert.deepEqual(occurrences(one({ starts_on: '2026-01-01', repeats: 'daily' }), '2026-12-30', '2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01'])
  })

  test('a monthly one on the 31st skips the months without one', () => {
    const monthly = one({ starts_on: '2026-10-31', repeats: 'monthly' })
    assert.deepEqual(occurrences(monthly, '2026-11-01', '2027-03-31'), ['2026-12-31', '2027-01-31', '2027-03-31'])
  })

  test('a yearly one on 29 February is only in leap years', () => {
    const yearly = one({ starts_on: '2024-02-29', repeats: 'yearly' })
    assert.deepEqual(occurrences(yearly, '2025-01-01', '2028-12-31'), ['2028-02-29'])
  })

  test('nothing before it starts', () => {
    assert.deepEqual(occurrences(one({ starts_on: '2027-01-05', repeats: 'weekly' }), '2026-12-01', '2026-12-31'), [])
  })
})

describe('what the calendar shows', () => {
  test('schedules and meetings from Tasks, all-day first, then by time', () => {
    const items = calendarItems({
      schedules: [one({ id: 'a', title: 'Gym', start_time: '07:00', repeats: 'daily' }), one({ id: 'b', title: 'Travel to Pune' })],
      meetings: [{ id: 'm', title: 'Client call', due_date: '2026-12-08', due_time: '16:00', assignee_name: 'Both', meet_link: 'https://meet.google.com/abc-defg-hij', recurrence: 'none', done_at: null }],
      from: '2026-12-08',
      to: '2026-12-09',
    })
    assert.deepEqual(
      items.map((i) => [i.day, i.title, i.kind]),
      [
        ['2026-12-08', 'Travel to Pune', 'schedule'],
        ['2026-12-08', 'Gym', 'schedule'],
        ['2026-12-08', 'Client call', 'meeting'],
        ['2026-12-09', 'Gym', 'schedule'],
      ]
    )
    assert.equal(items[2].href, '/tasks/m')
    assert.equal(items[3].href, '/schedules/a?on=2026-12-09')
  })

  test('a meeting outside the days asked for is left out', () => {
    const items = calendarItems({ meetings: [{ id: 'm', title: 'Call', due_date: '2027-01-02' }], from: '2026-12-01', to: '2026-12-31' })
    assert.equal(items.length, 0)
  })

  test('times read the way a calendar shows them', () => {
    assert.equal(shortTime('16:00'), '4 pm')
    assert.equal(shortTime('09:30'), '9:30 am')
    assert.equal(timeRange(null, null), 'All day')
    assert.equal(timeRange('16:00', '17:30'), '4:00 pm – 5:30 pm')
    assert.equal(dayHeading('2026-12-08', '2026-12-07'), 'Tomorrow · Tuesday 8 December')
    assert.equal(dayHeading('2027-01-04', '2026-12-07'), 'Monday 4 January 2027')
  })

  test('a timed thing is over once it ends; an all-day one when the day is', () => {
    assert.equal(isOver({ day: '2026-12-07', start: '10:00', end: '11:00' }, '2026-12-07', 10 * 60 + 30), false)
    assert.equal(isOver({ day: '2026-12-07', start: '10:00', end: '11:00' }, '2026-12-07', 11 * 60 + 1), true)
    assert.equal(isOver({ day: '2026-12-07', start: null }, '2026-12-07', 23 * 60), false)
    assert.equal(isOver({ day: '2026-12-06', start: null }, '2026-12-07', 0), true)
  })
})

describe('reminders for schedules', () => {
  const now = istMoment('2026-12-07', '10:00')

  test('15 minutes before a timed one, at 9 am for an all-day one', () => {
    const reminders = scheduleRemindersFor(
      [one({ start_time: '16:00', end_time: '17:00', place: 'Office' }), one({ id: 'sch-2', starts_on: '2026-12-09' })],
      's',
      now,
      '2026-12-07',
      '2026-12-31'
    )
    assert.equal(reminders[0].at, istMoment('2026-12-08', '15:45'))
    assert.equal(reminders[0].body, 'In 15 min, 4:00 pm – 5:00 pm · Office')
    assert.equal(reminders[0].url, '/schedules/sch-1?on=2026-12-08')
    assert.equal(reminders[1].at, istMoment('2026-12-09', '09:00'))
  })

  test('each day of a repeating one reminds, with its own number', () => {
    const reminders = scheduleRemindersFor([one({ start_time: '07:00', repeats: 'daily', repeat_until: '2026-12-10' })], 's', now, '2026-12-07', '2026-12-31')
    assert.equal(reminders.length, 3)
    assert.equal(new Set(reminders.map((r) => r.id)).size, 3)
  })

  test('only whoever it is for is reminded', () => {
    const later = one({ start_time: '18:00' })
    assert.equal(scheduleRemindersFor([later], 't', now, '2026-12-07', '2026-12-31').length, 0)
    assert.equal(scheduleRemindersFor([{ ...later, owner_id: null, for_both: true }], 't', now, '2026-12-07', '2026-12-31').length, 1)
  })
})

describe('notices about schedules', () => {
  const SKANDA = { id: 's', name: 'Skanda' }
  const TANISHA = { id: 't', name: 'Tanisha' }

  test('one added for both tells the other founder, never the one who added it', () => {
    const notices = scheduleNotices({ actor: SKANDA, schedule: one({ owner_id: null, for_both: true }), users: [SKANDA, TANISHA] })
    assert.deepEqual(notices, [{ userId: 't', kind: 'schedule', title: 'Skanda added a schedule for you both', url: '/schedules/sch-1' }])
  })

  test('editing it again tells nobody new', () => {
    const schedule = one({ owner_id: 't' })
    assert.equal(scheduleNotices({ actor: SKANDA, schedule, before: schedule, users: [SKANDA, TANISHA] }).length, 0)
  })
})

describe('schedules in the database', () => {
  let db

  before(async () => {
    db = new PGlite()
    for (const m of migrations.filter((m) => m.version < 19)) await db.exec(m.sql)
    // Tasks from before Schedules: the meetings among them become meetings.
    await db.exec(`
      INSERT INTO tasks (title, due_date, meet_link) VALUES ('Weekly review', '2026-12-08', 'https://meet.google.com/abc-defg-hij');
      INSERT INTO tasks (title, due_date) VALUES ('Meeting with Acme', '2026-12-09');
      INSERT INTO tasks (title, due_date) VALUES ('Client catch-up', '2026-12-10');
      INSERT INTO tasks (title, due_date) VALUES ('Send the proposal', '2026-12-09');
      INSERT INTO tasks (title) VALUES ('Plan a meeting someday');
      INSERT INTO tasks (title, due_date) VALUES ('Meetup photos', '2026-12-09');
    `)
    for (const m of migrations.filter((m) => m.version >= 19)) await db.exec(m.sql)
  })
  after(() => db.close())

  test('tasks that were meetings are marked as meetings', async () => {
    const { rows } = await db.query('SELECT title FROM tasks WHERE is_meeting ORDER BY title')
    assert.deepEqual(rows.map((r) => r.title), ['Client catch-up', 'Meeting with Acme', 'Weekly review'])
  })

  const add = (fields) => {
    const row = { title: 'Visit', starts_on: '2026-12-08', ...fields }
    const keys = Object.keys(row)
    return db.query(`INSERT INTO schedules (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row))
  }

  test('a schedule that ends before it starts is refused', async () => {
    await assert.rejects(add({ start_time: '16:00', end_time: '15:00' }), /schedule_ends_after_it_starts/)
    await assert.rejects(add({ end_time: '15:00' }), /schedule_ends_after_it_starts/)
    await add({ start_time: '16:00', end_time: '17:00' })
  })

  test('repeating until a day needs it to repeat, and to have started', async () => {
    await assert.rejects(add({ repeat_until: '2026-12-31' }), /repeats_until_after_the_start/)
    await assert.rejects(add({ repeats: 'weekly', repeat_until: '2026-12-01' }), /repeats_until_after_the_start/)
    await add({ repeats: 'weekly', repeat_until: '2026-12-31' })
  })

  test('only a Google Meet link is kept', async () => {
    await assert.rejects(add({ meet_link: 'https://evil.example/meet' }), /check/)
  })
})
