import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { initSchema } from '../schema.js'
import {
  checkIn, getPointsSummary, getTotalPoints, recordContribution, recordTransaction,
} from './engine.js'

function freshDatabase() {
  const database = new DatabaseSync(':memory:')
  initSchema(database)
  return database
}

test('a transaction earns 10 points plus the daily 5-point check-in', () => {
  const database = freshDatabase()
  const result = recordTransaction(database, 1, '2026-12-03')

  assert.equal(result.earned, 15)
  assert.deepEqual(result.events.map((event) => event.kind), ['transaction', 'check_in'])
  assert.equal(result.streak, 1)
  assert.equal(result.level.level, 2)
  assert.equal(result.leveledUp, true)
})

test('transaction points stop after 5 a day, so junk logging cannot farm points', () => {
  const database = freshDatabase()
  const earned = []
  for (let count = 0; count < 7; count += 1) {
    earned.push(recordTransaction(database, 1, '2026-12-03').earned)
  }

  assert.deepEqual(earned, [15, 10, 10, 10, 10, 0, 0])
  assert.equal(getTotalPoints(database, 1), 55)
})

test('check-in works without spending, once a day', () => {
  const database = freshDatabase()
  const first = checkIn(database, 1, '2026-12-03')
  const second = checkIn(database, 1, '2026-12-03')

  assert.equal(first.alreadyCheckedIn, false)
  assert.equal(first.earned, 5)
  assert.equal(second.alreadyCheckedIn, true)
  assert.equal(second.earned, 0)
  assert.equal(getTotalPoints(database, 1), 5)
})

test('a 7-day streak earns a 50-point bonus, and a missed day resets the streak', () => {
  const database = freshDatabase()
  const results = []
  for (let day = 1; day <= 7; day += 1) {
    results.push(checkIn(database, 1, `2026-12-0${day}`))
  }

  assert.equal(results[5].earned, 5)
  assert.equal(results[6].earned, 55)
  assert.deepEqual(results[6].events.map((event) => event.kind), ['check_in', 'streak_bonus'])
  assert.equal(results[6].streak, 7)

  const afterGap = checkIn(database, 1, '2026-12-09') // skipped the 8th
  assert.equal(afterGap.streak, 1)
})

test('spending, income and no-spend check-ins all keep a streak alive equally', () => {
  const database = freshDatabase()
  recordTransaction(database, 1, '2026-12-01') // spent something
  checkIn(database, 1, '2026-12-02') // spent nothing
  const third = recordTransaction(database, 1, '2026-12-03') // (income looks the same here)

  assert.equal(third.streak, 3)
})

test('goal contributions: $1 minimum for points, 3 a day, completion bonus', () => {
  const database = freshDatabase()
  const day = '2026-12-03'

  const tiny = recordContribution(database, 1, { goalId: 1, amountCents: 50, completed: false }, day)
  assert.deepEqual(tiny.events.map((event) => event.kind), ['check_in']) // no contribution points

  const earned = []
  for (let count = 0; count < 4; count += 1) {
    const result = recordContribution(database, 1, { goalId: 1, amountCents: 500, completed: false }, day)
    earned.push(result.events.filter((event) => event.kind === 'contribution').length)
  }
  assert.deepEqual(earned, [1, 1, 1, 0]) // capped at 3 a day

  const done = recordContribution(database, 1, { goalId: 1, amountCents: 500, completed: true }, day)
  assert.deepEqual(done.events.map((event) => event.kind), ['goal_completed'])
  assert.equal(done.earned, 50)
})

test('points summary: totals, level, streak, and today\'s check-in', () => {
  const database = freshDatabase()
  recordTransaction(database, 1, '2026-12-02')
  recordTransaction(database, 1, '2026-12-03')
  recordTransaction(database, 2, '2026-12-03') // someone else

  const summary = getPointsSummary(database, 1, '2026-12-03')
  assert.equal(summary.totalPoints, 30)
  assert.equal(summary.streak, 2)
  assert.equal(summary.checkedInToday, true)
  assert.equal(summary.level.level, 2)
  assert.equal(summary.recent.length, 4)
  assert.equal(summary.rules.checkIn.points, 5)

  assert.equal(getPointsSummary(database, 1, '2026-12-05').checkedInToday, false)
})
