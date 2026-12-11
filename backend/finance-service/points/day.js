const ONE_DAY = 86_400_000

export function isValidDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

// "Today" for the user. The browser can send its own local date in the
// x-client-date header so late-evening activity counts for the right day.
// It is only trusted if it's within one day of the server's UTC date, so
// nobody can fake dates to build a streak.
export function clientDay(request, now = new Date()) {
  const utcToday = now.toISOString().slice(0, 10)
  const sent = request.headers['x-client-date']

  if (!isValidDay(sent)) {
    return utcToday
  }

  const difference = Math.abs(
    Date.parse(`${sent}T00:00:00Z`) - Date.parse(`${utcToday}T00:00:00Z`),
  )
  return difference <= ONE_DAY ? sent : utcToday
}
