// How points are earned. Change the numbers here to tune the game.
//
// The streak counts "check-in days", NOT spending: any day you log a
// transaction (spending OR income), tap "No spending today", or add money to
// a goal counts, so nobody is encouraged to spend just to keep a streak.
export const RULES = {
  transaction: { points: 10, maxPerDay: 5 }, // capped so logging junk can't farm points
  checkIn: { points: 5 }, // once per day, earned by any activity above
  contribution: { points: 20, maxPerDay: 3, minCents: 100 }, // adding $1+ to a goal
  goalCompleted: { points: 50 },
  streakBonuses: { 7: 50, 30: 200, 100: 1000 }, // extra points when a streak hits these lengths
}
