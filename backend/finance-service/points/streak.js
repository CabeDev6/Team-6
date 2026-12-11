function dayNumber(day) {
  const [year, month, date] = day.split('-').map(Number)
  return Math.round(Date.UTC(year, month - 1, date) / 86_400_000)
}

// Consecutive check-in days ending today or yesterday (so your streak
// only breaks after a whole day with no check-in).
export function computeStreak(days, today) {
  const todayNumber = dayNumber(today)
  const numbers = [...new Set(days.map(dayNumber))]
    .filter((number) => number <= todayNumber)
    .sort((a, b) => b - a)

  if (numbers.length === 0 || todayNumber - numbers[0] > 1) {
    return 0
  }

  let streak = 1
  for (let index = 1; index < numbers.length; index += 1) {
    if (numbers[index - 1] - numbers[index] !== 1) {
      break
    }
    streak += 1
  }

  return streak
}
