import { Router } from 'express'
import { inTransaction, recordContribution } from '../points/engine.js'
import { clientDay } from '../points/day.js'
import { validateContribution, validateGoal } from './validation.js'

const goalSelect = 'SELECT id, name, target_cents, saved_cents, completed_at, created_at FROM goals'

function formatGoal(row) {
  return {
    id: row.id,
    name: row.name,
    targetCents: row.target_cents,
    savedCents: row.saved_cents,
    percent: Math.min(100, Math.floor((row.saved_cents * 100) / row.target_cents)),
    completed: row.completed_at !== null,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  }
}

function parseId(value) {
  return /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null
}

const badId = { error: 'Goal id must be a positive integer.' }
const notFound = { error: 'Goal not found.' }

export function createGoalRouter(database, requireUser) {
  const router = Router()

  function findGoal(id, userId) {
    return database.prepare(`${goalSelect} WHERE id = ? AND user_id = ?`).get(id, userId)
  }

  router.get('/', requireUser, (request, response) => {
    const rows = database
      .prepare(`
        ${goalSelect}
        WHERE user_id = ?
        ORDER BY completed_at IS NOT NULL, id DESC
      `)
      .all(request.user.id)

    return response.json({ goals: rows.map(formatGoal) })
  })

  router.post('/', requireUser, (request, response) => {
    const result = validateGoal(request.body)
    if (result.error) {
      return response.status(400).json({ error: result.error })
    }

    const inserted = database
      .prepare('INSERT INTO goals (user_id, name, target_cents) VALUES (?, ?, ?)')
      .run(request.user.id, result.goal.name, result.goal.targetCents)
    const row = findGoal(Number(inserted.lastInsertRowid), request.user.id)

    return response.status(201).json({ goal: formatGoal(row) })
  })

  // Add money to a goal. Earns points, and a bonus when the goal is reached.
  router.post('/:id/contributions', requireUser, (request, response) => {
    const id = parseId(request.params.id)
    if (!id) {
      return response.status(400).json(badId)
    }

    const result = validateContribution(request.body)
    if (result.error) {
      return response.status(400).json({ error: result.error })
    }

    const { amountCents } = result.contribution
    const userId = request.user.id
    const day = clientDay(request)

    const outcome = inTransaction(database, () => {
      const goal = findGoal(id, userId)
      if (!goal) {
        return { status: 404, body: notFound }
      }
      if (goal.completed_at !== null) {
        return { status: 400, body: { error: 'This goal has already been reached.' } }
      }

      const saved = goal.saved_cents + amountCents
      const completed = saved >= goal.target_cents
      database
        .prepare('UPDATE goals SET saved_cents = ?, completed_at = ? WHERE id = ? AND user_id = ?')
        .run(saved, completed ? new Date().toISOString() : null, id, userId)

      const points = recordContribution(database, userId, { goalId: id, amountCents, completed }, day)
      return { status: 201, body: { goal: formatGoal(findGoal(id, userId)), points } }
    })

    return response.status(outcome.status).json(outcome.body)
  })

  router.delete('/:id', requireUser, (request, response) => {
    const id = parseId(request.params.id)
    if (!id) {
      return response.status(400).json(badId)
    }

    const deleted = database
      .prepare('DELETE FROM goals WHERE id = ? AND user_id = ?')
      .run(id, request.user.id)

    if (deleted.changes === 0) {
      return response.status(404).json(notFound)
    }

    return response.status(204).end()
  })

  return router
}
