const MAX_CENTS = 10_000_000_000 // $100,000,000

function isValidAmount(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_CENTS
}

export function validateGoal(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Goal details must be an object.' }
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (name.length < 1 || name.length > 60) {
    return { error: 'name must be 1 to 60 characters.' }
  }

  if (!isValidAmount(body.targetCents)) {
    return { error: 'targetCents must be a positive integer.' }
  }

  return { goal: { name, targetCents: body.targetCents } }
}

export function validateContribution(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Contribution details must be an object.' }
  }

  if (!isValidAmount(body.amountCents)) {
    return { error: 'amountCents must be a positive integer.' }
  }

  return { contribution: { amountCents: body.amountCents } }
}
