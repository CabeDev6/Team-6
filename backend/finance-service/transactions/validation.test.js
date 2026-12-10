import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { seedTransactionCategories } from './categories.js'
import { validateTransaction } from './validation.js'

function createCategoryDatabase() {
  const database = new DatabaseSync(':memory:')
  database.exec(`
    CREATE TABLE transaction_categories (
      id INTEGER PRIMARY KEY,
      type TEXT NOT NULL,
      name TEXT NOT NULL COLLATE NOCASE,
      UNIQUE (type, name),
      UNIQUE (id, type)
    )
  `)
  seedTransactionCategories(database)
  return database
}

test('validates cents and normalizes transaction details', (context) => {
  const database = createCategoryDatabase()
  context.after(() => database.close())

  const result = validateTransaction(database, {
    amountCents: 1250,
    type: 'spending',
    category: 'groceries',
    occurredAt: '2026-12-09T17:00:00-08:00',
    notes: '  Weekly groceries  ',
  })

  const expectedCategoryId = database
    .prepare('SELECT id FROM transaction_categories WHERE type = ? AND name = ?')
    .get('spending', 'Groceries').id

  assert.deepEqual(result.transaction, {
    amountCents: 1250,
    categoryId: expectedCategoryId,
    category: 'Groceries',
    type: 'spending',
    occurredAt: '2026-12-10T01:00:00.000Z',
    notes: 'Weekly groceries',
  })
})

test('rejects invalid cents, categories, and date-times', (context) => {
  const database = createCategoryDatabase()
  context.after(() => database.close())

  const validTransaction = {
    amountCents: 1250,
    type: 'spending',
    category: 'Groceries',
    occurredAt: '2026-12-09T17:00:00-08:00',
  }

  assert.match(
    validateTransaction(database, { ...validTransaction, amountCents: 12.5 }).error,
    /positive integer/,
  )
  assert.match(
    validateTransaction(database, { ...validTransaction, category: 'Salary' }).error,
    /valid category/,
  )
  assert.match(
    validateTransaction(database, {
      ...validTransaction,
      occurredAt: '2026-02-30T12:00:00Z',
    }).error,
    /ISO 8601/,
  )
})
