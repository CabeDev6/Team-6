// Total points needed to REACH level L (for L up to SOFT_CAP) is about
// A * (L - 1)^P, rounded to a multiple of 10. Early levels come fast, each
// later level costs a bit more, and past SOFT_CAP every level costs a flat,
// very large amount, so level 100 is the "soft cap".
const LEVEL_A = 12.5
const LEVEL_P = 1.68
export const SOFT_CAP = 100
export const POST_CAP_POINTS = 5000

export function pointsForLevel(level) {
  if (level <= 1) {
    return 0
  }

  if (level <= SOFT_CAP) {
    return Math.round((LEVEL_A * (level - 1) ** LEVEL_P) / 10) * 10
  }

  return pointsForLevel(SOFT_CAP) + (level - SOFT_CAP) * POST_CAP_POINTS
}

export function levelFromPoints(points) {
  const safePoints = Math.max(0, points)
  const capPoints = pointsForLevel(SOFT_CAP)

  if (safePoints >= capPoints) {
    return SOFT_CAP + Math.floor((safePoints - capPoints) / POST_CAP_POINTS)
  }

  let level = Math.floor((safePoints / LEVEL_A) ** (1 / LEVEL_P)) + 1
  level = Math.min(Math.max(level, 1), SOFT_CAP)

  // Fix any off-by-one from rounding.
  while (level < SOFT_CAP && pointsForLevel(level + 1) <= safePoints) level += 1
  while (level > 1 && pointsForLevel(level) > safePoints) level -= 1

  return level
}

export function levelProgress(points) {
  const level = levelFromPoints(points)
  const floor = pointsForLevel(level)
  const next = pointsForLevel(level + 1)

  return {
    level,
    pointsIntoLevel: points - floor,
    pointsNeeded: next - floor,
    pointsToNext: next - points,
  }
}
