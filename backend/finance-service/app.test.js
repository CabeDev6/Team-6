import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SERVICE_KEY, asUser, createTransaction, startApp, validTransaction,
} from './testSupport.js'

test('GET /health is public', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/health`)

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok', service: 'finance-service' })
})

test('401 when there is no api key and no session', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/api/transactions`)

  assert.equal(response.status, 401)
})

test('401 when the api key is wrong', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/api/transactions`, {
    headers: { 'x-api-key': 'wrong', 'x-user-id': '1' },
  })

  assert.equal(response.status, 401)
})

test('400 when the api key is right but x-user-id is missing or invalid', async (context) => {
  const baseUrl = await startApp(context)

  for (const userId of [undefined, 'abc', '0', '-5', '1.5']) {
    const headers = { 'x-api-key': SERVICE_KEY }
    if (userId !== undefined) headers['x-user-id'] = userId

    const response = await fetch(`${baseUrl}/api/transactions`, { headers })
    assert.equal(response.status, 400, `x-user-id = ${userId}`)
  }
})

test('creates a transaction and lists it, and users only see their own', async (context) => {
  const baseUrl = await startApp(context)

  const created = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: asUser(1),
    body: JSON.stringify(validTransaction),
  })
  assert.equal(created.status, 201)
  assert.equal((await created.json()).transaction.category, 'Groceries')

  const mine = await fetch(`${baseUrl}/api/transactions`, { headers: asUser(1) })
  assert.equal((await mine.json()).transactions.length, 1)

  const theirs = await fetch(`${baseUrl}/api/transactions`, { headers: asUser(2) })
  assert.deepEqual((await theirs.json()).transactions, [])
})

test('400 for an invalid transaction and for malformed JSON', async (context) => {
  const baseUrl = await startApp(context)

  const badAmount = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: asUser(1),
    body: JSON.stringify({ ...validTransaction, amountCents: -5 }),
  })
  assert.equal(badAmount.status, 400)

  const badJson = await fetch(`${baseUrl}/api/transactions`, {
    method: 'POST',
    headers: asUser(1),
    body: '{not json',
  })
  assert.equal(badJson.status, 400)
})

test('404 with a JSON body for unknown routes', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/api/nope`, { headers: asUser(1) })

  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: 'Not found.' })
})

// ---------- step 2: get one, edit, delete ----------

test('GET one: found, not found, other user, bad id', async (context) => {
  const baseUrl = await startApp(context)
  const created = await createTransaction(baseUrl, 1)

  const found = await fetch(`${baseUrl}/api/transactions/${created.id}`, { headers: asUser(1) })
  assert.equal(found.status, 200)
  assert.equal((await found.json()).transaction.id, created.id)

  const missing = await fetch(`${baseUrl}/api/transactions/9999`, { headers: asUser(1) })
  assert.equal(missing.status, 404)

  const otherUser = await fetch(`${baseUrl}/api/transactions/${created.id}`, { headers: asUser(2) })
  assert.equal(otherUser.status, 404)

  const badId = await fetch(`${baseUrl}/api/transactions/abc`, { headers: asUser(1) })
  assert.equal(badId.status, 400)
})

test('/categories still works (is not mistaken for an id)', async (context) => {
  const baseUrl = await startApp(context)
  const response = await fetch(`${baseUrl}/api/transactions/categories`, { headers: asUser(1) })

  assert.equal(response.status, 200)
  assert.ok((await response.json()).categories.spending.includes('Groceries'))
})

test('PUT changes every field', async (context) => {
  const baseUrl = await startApp(context)
  const created = await createTransaction(baseUrl, 1)

  const response = await fetch(`${baseUrl}/api/transactions/${created.id}`, {
    method: 'PUT',
    headers: asUser(1),
    body: JSON.stringify({
      amountCents: 99900,
      type: 'income',
      category: 'Salary',
      occurredAt: '2026-12-10T08:00:00Z',
      notes: 'Paycheck',
    }),
  })
  assert.equal(response.status, 200)

  const { transaction } = await response.json()
  assert.equal(transaction.id, created.id)
  assert.equal(transaction.amountCents, 99900)
  assert.equal(transaction.type, 'income')
  assert.equal(transaction.category, 'Salary')
  assert.equal(transaction.occurredAt, '2026-12-10T08:00:00.000Z')
  assert.equal(transaction.notes, 'Paycheck')

  const list = await fetch(`${baseUrl}/api/transactions`, { headers: asUser(1) })
  assert.equal((await list.json()).transactions.length, 1) // edited, not duplicated
})

test('PUT: 400 for bad input (and nothing changes), 404 for missing or someone else\'s', async (context) => {
  const baseUrl = await startApp(context)
  const created = await createTransaction(baseUrl, 1)
  const url = `${baseUrl}/api/transactions/${created.id}`

  const bad = await fetch(url, {
    method: 'PUT',
    headers: asUser(1),
    body: JSON.stringify({ ...validTransaction, amountCents: 0 }),
  })
  assert.equal(bad.status, 400)

  const unchanged = await (await fetch(url, { headers: asUser(1) })).json()
  assert.equal(unchanged.transaction.amountCents, 1250)

  const missing = await fetch(`${baseUrl}/api/transactions/9999`, {
    method: 'PUT',
    headers: asUser(1),
    body: JSON.stringify(validTransaction),
  })
  assert.equal(missing.status, 404)

  const otherUser = await fetch(url, {
    method: 'PUT',
    headers: asUser(2),
    body: JSON.stringify({ ...validTransaction, amountCents: 1 }),
  })
  assert.equal(otherUser.status, 404)

  const stillUnchanged = await (await fetch(url, { headers: asUser(1) })).json()
  assert.equal(stillUnchanged.transaction.amountCents, 1250)
})

test('DELETE removes it (204), then it is gone (404)', async (context) => {
  const baseUrl = await startApp(context)
  const created = await createTransaction(baseUrl, 1)
  const url = `${baseUrl}/api/transactions/${created.id}`

  const deleted = await fetch(url, { method: 'DELETE', headers: asUser(1) })
  assert.equal(deleted.status, 204)

  assert.equal((await fetch(url, { headers: asUser(1) })).status, 404)
  assert.equal((await fetch(url, { method: 'DELETE', headers: asUser(1) })).status, 404)
})

test('DELETE: cannot delete someone else\'s transaction', async (context) => {
  const baseUrl = await startApp(context)
  const created = await createTransaction(baseUrl, 1)
  const url = `${baseUrl}/api/transactions/${created.id}`

  const attempt = await fetch(url, { method: 'DELETE', headers: asUser(2) })
  assert.equal(attempt.status, 404)

  assert.equal((await fetch(url, { headers: asUser(1) })).status, 200) // still there
})
