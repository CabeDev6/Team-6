import assert from 'node:assert/strict'
import test from 'node:test'
import { clientDay, isValidDay } from './day.js'
import { POST_CAP_POINTS, SOFT_CAP, levelFromPoints, levelProgress, pointsForLevel } from './levels.js'
import { computeStreak } from './streak.js'

test('early levels are fast: level 2 at 10 points, level 3 at 40', () => {
  assert.equal(levelFromPoints(0), 1)
  assert.equal(levelFromPoints(9), 1)
  assert.equal(levelFromPoints(10), 2)
  assert.equal(levelFromPoints(40), 3)
})

test('level curve always rises, and levelFromPoints undoes pointsForLevel', () => {
  for (let level = 2; level <= 250; level += 1) {
    assert.ok(pointsForLevel(level) > pointsForLevel(level - 1), `rises at ${level}`)
    assert.equal(levelFromPoints(pointsForLevel(level)), level)
    assert.equal(levelFromPoints(pointsForLevel(level) - 1), level - 1)
  }
})

test('soft cap: level 100 is the wall, every level after costs a flat 5,000', () => {
  const cap = pointsForLevel(SOFT_CAP)
  assert.equal(levelFromPoints(cap), 100)
  assert.equal(levelFromPoints(cap + POST_CAP_POINTS - 1), 100)
  assert.equal(levelFromPoints(cap + POST_CAP_POINTS), 101)
  assert.ok(POST_CAP_POINTS > 5 * (cap - pointsForLevel(99)))
})

test('levelProgress reports where you are inside the level', () => {
  assert.deepEqual(levelProgress(60), {
    level: 3, pointsIntoLevel: 20, pointsNeeded: 40, pointsToNext: 20,
  })
})

test('streaks: consecutive days, grace for yesterday, broken by a gap', () => {
  assert.equal(computeStreak([], '2026-12-03'), 0)
  assert.equal(computeStreak(['2026-12-03'], '2026-12-03'), 1)
  assert.equal(computeStreak(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-03'), 3)
  assert.equal(computeStreak(['2026-12-01', '2026-12-02'], '2026-12-03'), 2) // not checked in yet today
  assert.equal(computeStreak(['2026-12-01'], '2026-12-03'), 0) // missed a full day
  assert.equal(computeStreak(['2026-12-03', '2026-12-03', '2026-12-02'], '2026-12-03'), 2) // duplicates ignored
  assert.equal(computeStreak(['2026-11-30', '2026-12-01'], '2026-12-01'), 2) // month boundary
})

test('day helper: validates dates and only trusts a client date within a day of UTC', () => {
  assert.equal(isValidDay('2026-12-03'), true)
  for (const bad of ['2026-13-01', '2026-02-30', '12/03/2026', '', undefined, 5]) {
    assert.equal(isValidDay(bad), false, String(bad))
  }

  const now = new Date('2026-12-03T05:00:00Z')
  const withHeader = (value) => ({ headers: value === undefined ? {} : { 'x-client-date': value } })
  assert.equal(clientDay(withHeader(undefined), now), '2026-12-03') // none sent
  assert.equal(clientDay(withHeader('2026-12-02'), now), '2026-12-02') // west of UTC: still yesterday locally
  assert.equal(clientDay(withHeader('2026-12-04'), now), '2026-12-04') // east of UTC
  assert.equal(clientDay(withHeader('2026-12-20'), now), '2026-12-03') // too far: ignored
  assert.equal(clientDay(withHeader('2020-01-01'), now), '2026-12-03') // too far: ignored
  assert.equal(clientDay(withHeader('nonsense'), now), '2026-12-03') // invalid: ignored
})
