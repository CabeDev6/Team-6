import express from 'express'
import { createRequireUser } from './requireUser.js'
import { createGoalRouter } from './goals/routes.js'
import { createPointsRouter } from './points/routes.js'
import { createTransactionRouter } from './transactions/routes.js'

export function createApp({ database, requireSession, serviceKey }) {
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '10kb' }))

  // Public: no key needed, so other services can check we're alive.
  app.get('/health', (request, response) => {
    response.json({ status: 'ok', service: 'finance-service' })
  })

  const requireUser = createRequireUser({ serviceKey, requireSession })
  app.use('/api/transactions', createTransactionRouter(database, requireUser))
  app.use('/api/goals', createGoalRouter(database, requireUser))
  app.use('/api/points', createPointsRouter(database, requireUser))

  app.use((request, response) => {
    response.status(404).json({ error: 'Not found.' })
  })

  app.use((error, request, response, next) => {
    if (response.headersSent) {
      return next(error)
    }

    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
      return response.status(400).json({ error: 'Request body must be valid JSON.' })
    }

    console.error('Finance service error:', error)
    return response.status(500).json({ error: 'Something went wrong. Please try again.' })
  })

  return app
}
