import { Router } from 'express'
import { clientDay } from '../points/day.js'
import { inTransaction, recordTransaction } from '../points/engine.js'
import { validateTransaction } from './validation.js'

const transactionSelect = `
  SELECT transactions.id,
         transactions.amount_cents,
         transactions.type,
         transaction_categories.name AS category,
         transactions.occurred_at,
         transactions.notes,
         transactions.created_at
  FROM transactions
  JOIN transaction_categories
    ON transaction_categories.id = transactions.category_id
   AND transaction_categories.type = transactions.type
`

function formatTransaction(row) {
  return {
    id: row.id,
    amountCents: row.amount_cents,
    type: row.type,
    category: row.category,
    occurredAt: row.occurred_at,
    notes: row.notes,
    createdAt: row.created_at,
  }
}

// Turns the "5" in /api/transactions/5 into the number 5 (or null if it isn't one).
function parseId(value) {
  return /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null
}

const badId = { error: 'Transaction id must be a positive integer.' }
const notFound = { error: 'Transaction not found.' }

export function createTransactionRouter(database, requireUser) {
  const router = Router()

  // Only finds the transaction if it belongs to this user.
  function findTransaction(id, userId) {
    return database
      .prepare(`
        ${transactionSelect}
        WHERE transactions.id = ? AND transactions.user_id = ?
      `)
      .get(id, userId)
  }

  // NOTE: /categories must stay above /:id, or "categories" would be read as an id.
  router.get('/categories', requireUser, (request, response) => {
    const categories = { spending: [], income: [] }
    const rows = database
      .prepare('SELECT type, name FROM transaction_categories ORDER BY name')
      .all()

    for (const row of rows) {
      categories[row.type].push(row.name)
    }

    return response.json({ categories })
  })

  router.get('/', requireUser, (request, response) => {
    const rows = database
      .prepare(`
        ${transactionSelect}
        WHERE transactions.user_id = ?
        ORDER BY transactions.occurred_at DESC, transactions.id DESC
      `)
      .all(request.user.id)

    return response.json({ transactions: rows.map(formatTransaction) })
  })

  router.get('/:id', requireUser, (request, response) => {
    const id = parseId(request.params.id)
    if (!id) {
      return response.status(400).json(badId)
    }

    const row = findTransaction(id, request.user.id)
    if (!row) {
      return response.status(404).json(notFound)
    }

    return response.json({ transaction: formatTransaction(row) })
  })

  router.post('/', requireUser, (request, response) => {
    const result = validateTransaction(database, request.body)
    if (result.error) {
      return response.status(400).json({ error: result.error })
    }

    const transaction = result.transaction
    const day = clientDay(request)

    // Save the transaction and award its points together, or neither.
    const { row, points } = inTransaction(database, () => {
      const inserted = database
        .prepare(`
          INSERT INTO transactions (
            user_id, category_id, type, amount_cents, occurred_at, notes
          )
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(
          request.user.id,
          transaction.categoryId,
          transaction.type,
          transaction.amountCents,
          transaction.occurredAt,
          transaction.notes,
        )

      return {
        row: findTransaction(Number(inserted.lastInsertRowid), request.user.id),
        points: recordTransaction(database, request.user.id, day),
      }
    })

    return response.status(201).json({ transaction: formatTransaction(row), points })
  })

  // Edit: send the whole transaction again (same fields as POST).
  router.put('/:id', requireUser, (request, response) => {
    const id = parseId(request.params.id)
    if (!id) {
      return response.status(400).json(badId)
    }

    const result = validateTransaction(database, request.body)
    if (result.error) {
      return response.status(400).json({ error: result.error })
    }

    const transaction = result.transaction
    const updated = database
      .prepare(`
        UPDATE transactions
        SET category_id = ?, type = ?, amount_cents = ?, occurred_at = ?, notes = ?
        WHERE id = ? AND user_id = ?
      `)
      .run(
        transaction.categoryId,
        transaction.type,
        transaction.amountCents,
        transaction.occurredAt,
        transaction.notes,
        id,
        request.user.id,
      )

    if (updated.changes === 0) {
      return response.status(404).json(notFound)
    }

    const row = findTransaction(id, request.user.id)
    return response.json({ transaction: formatTransaction(row) })
  })

  router.delete('/:id', requireUser, (request, response) => {
    const id = parseId(request.params.id)
    if (!id) {
      return response.status(400).json(badId)
    }

    const deleted = database
      .prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?')
      .run(id, request.user.id)

    if (deleted.changes === 0) {
      return response.status(404).json(notFound)
    }

    return response.status(204).end()
  })

  return router
}
