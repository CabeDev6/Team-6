import { Router } from 'express'
import { checkIn, getPointsSummary, inTransaction } from './engine.js'
import { clientDay } from './day.js'

export function createPointsRouter(database, requireUser) {
  const router = Router()

  router.get('/', requireUser, (request, response) => {
    return response.json(getPointsSummary(database, request.user.id, clientDay(request)))
  })

  // "No spending today": keeps your streak going without logging anything.
  router.post('/check-in', requireUser, (request, response) => {
    const day = clientDay(request)
    const result = inTransaction(database, () => checkIn(database, request.user.id, day))

    return response.status(result.alreadyCheckedIn ? 200 : 201).json({ points: result })
  })

  return router
}
