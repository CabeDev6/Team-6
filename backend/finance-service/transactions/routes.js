import { Router } from 'express'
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

export function createTransactionRouter(database, requireSession) {
  const router = Router()

  router.get('/categories', requireSession, (request, response) => {
    const categories = { spending: [], income: [] }
    const rows = database
      .prepare('SELECT type, name FROM transaction_categories ORDER BY name')
      .all()

    for (const row of rows) {
      categories[row.type].push(row.name)
    }

    return response.json({ categories })
  })

  router.get('/', requireSession, (request, response) => {
    const rows = database
      .prepare(`
        ${transactionSelect}
        WHERE transactions.user_id = ?
        ORDER BY transactions.occurred_at DESC, transactions.id DESC
      `)
      .all(request.user.id)

    return response.json({ transactions: rows.map(formatTransaction) })
  })

  router.post('/', requireSession, (request, response) => {
    const result = validateTransaction(database, request.body)
    if (result.error) {
      return response.status(400).json({ error: result.error })
    }

    const transaction = result.transaction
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
    const row = database
      .prepare(`
        ${transactionSelect}
        WHERE transactions.id = ? AND transactions.user_id = ?
      `)
      .get(Number(inserted.lastInsertRowid), request.user.id)

    return response.status(201).json({ transaction: formatTransaction(row) })
  })

  return router
}
