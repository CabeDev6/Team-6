import { timingSafeEqual } from 'node:crypto'

function keysMatch(received, expected) {
  const a = Buffer.from(typeof received === 'string' ? received : '')
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Two ways in:
//  1. Other services (the gateway, the AI agent) send "x-api-key" and "x-user-id".
//  2. The browser's session cookie. TEMPORARY: remove once the gateway checks
//     sessions itself and forwards x-user-id.
export function createRequireUser({ serviceKey, requireSession }) {
  return function requireUser(request, response, next) {
    const apiKey = request.headers['x-api-key']
    if (apiKey === undefined) {
      return requireSession(request, response, next)
    }

    if (!keysMatch(apiKey, serviceKey)) {
      return response.status(401).json({ error: 'Missing or invalid x-api-key.' })
    }

    const userId = request.headers['x-user-id']
    if (typeof userId !== 'string' || !/^[1-9]\d{0,14}$/.test(userId)) {
      return response.status(400).json({ error: 'x-user-id must be a positive integer.' })
    }

    request.user = { id: Number(userId) }
    return next()
  }
}
