import { RULES } from './rules.js'
import { levelFromPoints, levelProgress } from './levels.js'
import { computeStreak } from './streak.js'

// Runs `work` as one all-or-nothing database transaction.
export function inTransaction(database, work) {
  database.exec('BEGIN')
  try {
    const result = work()
    database.exec('COMMIT')
    return result
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

export function getTotalPoints(database, userId) {
  return database
    .prepare('SELECT COALESCE(SUM(points), 0) AS total FROM point_events WHERE user_id = ?')
    .get(userId).total
}

function addEvent(database, userId, kind, points, day, refId = null) {
  database
    .prepare(`
      INSERT INTO point_events (user_id, kind, points, day, ref_id)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(userId, kind, points, day, refId)

  return { kind, points }
}

function countEvents(database, userId, kind, day) {
  return database
    .prepare('SELECT COUNT(*) AS count FROM point_events WHERE user_id = ? AND kind = ? AND day = ?')
    .get(userId, kind, day).count
}

export function getStreak(database, userId, today) {
  const days = database
    .prepare("SELECT DISTINCT day FROM point_events WHERE user_id = ? AND kind = 'check_in'")
    .all(userId)
    .map((row) => row.day)

  return computeStreak(days, today)
}

// Once per day: the check-in points, plus a bonus if it completes a 7/30/100 day streak.
function awardCheckIn(database, userId, day) {
  if (countEvents(database, userId, 'check_in', day) > 0) {
    return []
  }

  const events = [addEvent(database, userId, 'check_in', RULES.checkIn.points, day)]
  const bonus = RULES.streakBonuses[getStreak(database, userId, day)]
  if (bonus) {
    events.push(addEvent(database, userId, 'streak_bonus', bonus, day))
  }

  return events
}

// What we send back to the frontend after something earns points.
function buildResult(database, userId, day, events, totalBefore) {
  const totalPoints = getTotalPoints(database, userId)
  const level = levelProgress(totalPoints)

  return {
    earned: events.reduce((sum, event) => sum + event.points, 0),
    events,
    totalPoints,
    level,
    leveledUp: level.level > levelFromPoints(totalBefore),
    streak: getStreak(database, userId, day),
  }
}

export function recordTransaction(database, userId, day) {
  const totalBefore = getTotalPoints(database, userId)
  const events = []

  if (countEvents(database, userId, 'transaction', day) < RULES.transaction.maxPerDay) {
    events.push(addEvent(database, userId, 'transaction', RULES.transaction.points, day))
  }
  events.push(...awardCheckIn(database, userId, day))

  return buildResult(database, userId, day, events, totalBefore)
}

// The "No spending today" button.
export function checkIn(database, userId, day) {
  const totalBefore = getTotalPoints(database, userId)
  const events = awardCheckIn(database, userId, day)

  return {
    alreadyCheckedIn: events.length === 0,
    ...buildResult(database, userId, day, events, totalBefore),
  }
}

export function recordContribution(database, userId, { goalId, amountCents, completed }, day) {
  const totalBefore = getTotalPoints(database, userId)
  const events = []
  const rule = RULES.contribution

  if (
    amountCents >= rule.minCents &&
    countEvents(database, userId, 'contribution', day) < rule.maxPerDay
  ) {
    events.push(addEvent(database, userId, 'contribution', rule.points, day, goalId))
  }
  if (completed) {
    events.push(addEvent(database, userId, 'goal_completed', RULES.goalCompleted.points, day, goalId))
  }
  events.push(...awardCheckIn(database, userId, day))

  return buildResult(database, userId, day, events, totalBefore)
}

export function getPointsSummary(database, userId, today) {
  const totalPoints = getTotalPoints(database, userId)
  const recent = database
    .prepare(`
      SELECT kind, points, day, created_at AS createdAt
      FROM point_events
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT 10
    `)
    .all(userId)

  return {
    totalPoints,
    level: levelProgress(totalPoints),
    streak: getStreak(database, userId, today),
    checkedInToday: countEvents(database, userId, 'check_in', today) > 0,
    recent,
    rules: RULES,
  }
}
