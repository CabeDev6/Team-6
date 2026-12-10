function parseOccurredAt(value) {
  if (typeof value !== 'string') {
    return null
  }

  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|([+-])(\d{2}):(\d{2}))$/,
  )

  if (!match) {
    return null
  }

  const [
    ,
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
    secondText,
    zone,
    ,
    zoneHourText,
    zoneMinuteText,
  ] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const hour = Number(hourText)
  const minute = Number(minuteText)
  const second = Number(secondText || 0)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(0, 0, 0, 0)

  if (
    year < 1000 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null
  }

  if (zone !== 'Z') {
    const zoneHour = Number(zoneHourText)
    const zoneMinute = Number(zoneMinuteText)
    if (
      zoneHour > 14 ||
      zoneMinute > 59 ||
      (zoneHour === 14 && zoneMinute !== 0)
    ) {
      return null
    }
  }

  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null
}

export function validateTransaction(database, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Transaction details must be an object.' }
  }

  const amountCents = body.amountCents
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    return { error: 'amountCents must be a positive integer.' }
  }

  if (body.type !== 'spending' && body.type !== 'income') {
    return { error: "Type must be 'spending' or 'income'." }
  }

  const categoryName =
    typeof body.category === 'string' ? body.category.trim() : ''
  const category = database
    .prepare(`
      SELECT id, name
      FROM transaction_categories
      WHERE type = ? AND name = ? COLLATE NOCASE
    `)
    .get(body.type, categoryName)

  if (!category) {
    return { error: 'Choose a valid category for this transaction type.' }
  }

  const occurredAt = parseOccurredAt(body.occurredAt)
  if (!occurredAt) {
    return {
      error: 'occurredAt must be an ISO 8601 date and time with a timezone.',
    }
  }

  const notes = body.notes === undefined || body.notes === null ? '' : body.notes
  if (typeof notes !== 'string' || notes.trim().length > 1000) {
    return { error: 'Notes must be a string of 1000 characters or fewer.' }
  }

  return {
    transaction: {
      amountCents,
      categoryId: category.id,
      category: category.name,
      type: body.type,
      occurredAt,
      notes: notes.trim(),
    },
  }
}
