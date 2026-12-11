import assert from 'node:assert/strict'
import test from 'node:test'
import { createTransaction, dayOffset, send, startApp } from './testSupport.js'

test('POST /transactions now also returns the points you earned', async (context) => {
  const baseUrl = await startApp(context)
  const { status, body } = await send(baseUrl, 'POST', '/api/transactions', 1, {
    amountCents: 1250, type: 'spending', category: 'Groceries', occurredAt: '2026-12-09T17:00:00-08:00',
  })

  assert.equal(status, 201)
  assert.equal(body.transaction.category, 'Groceries')
  assert.equal(body.points.earned, 15)
  assert.equal(body.points.totalPoints, 15)
  assert.equal(body.points.leveledUp, true)
  assert.equal(body.points.streak, 1)
})

test('GET /api/points: a new user starts at level 1 with nothing', async (context) => {
  const baseUrl = await startApp(context)
  const { status, body } = await send(baseUrl, 'GET', '/api/points', 1)

  assert.equal(status, 200)
  assert.equal(body.totalPoints, 0)
  assert.equal(body.level.level, 1)
  assert.equal(body.streak, 0)
  assert.equal(body.checkedInToday, false)
  assert.deepEqual(body.recent, [])
})

test('logging on 3 days in a row builds a 3-day streak', async (context) => {
  const baseUrl = await startApp(context)
  const results = []
  for (const offset of [-1, 0, 1]) {
    const headers = { 'x-client-date': dayOffset(offset) }
    const { body } = await send(baseUrl, 'POST', '/api/transactions', 1, {
      amountCents: 500, type: 'income', category: 'Gift', occurredAt: '2026-12-09T17:00:00Z',
    }, headers)
    results.push(body.points.streak)
  }
  assert.deepEqual(results, [1, 2, 3])

  const { body } = await send(baseUrl, 'GET', '/api/points', 1, undefined, { 'x-client-date': dayOffset(1) })
  assert.equal(body.streak, 3)
  assert.equal(body.totalPoints, 45)
  assert.equal(body.level.level, 3)
})

test('POST /api/points/check-in: "no spending today" counts once a day', async (context) => {
  const baseUrl = await startApp(context)

  const first = await send(baseUrl, 'POST', '/api/points/check-in', 1)
  assert.equal(first.status, 201)
  assert.equal(first.body.points.earned, 5)
  assert.equal(first.body.points.streak, 1)

  const second = await send(baseUrl, 'POST', '/api/points/check-in', 1)
  assert.equal(second.status, 200)
  assert.equal(second.body.points.alreadyCheckedIn, true)
  assert.equal(second.body.points.earned, 0)

  const summary = await send(baseUrl, 'GET', '/api/points', 1)
  assert.equal(summary.body.totalPoints, 5)
  assert.equal(summary.body.checkedInToday, true)
})

test('points are per user', async (context) => {
  const baseUrl = await startApp(context)
  await createTransaction(baseUrl, 1)

  const other = await send(baseUrl, 'GET', '/api/points', 2)
  assert.equal(other.body.totalPoints, 0)
})

test('points and goals need credentials', async (context) => {
  const baseUrl = await startApp(context)

  for (const path of ['/api/points', '/api/goals']) {
    assert.equal((await fetch(`${baseUrl}${path}`)).status, 401, path)
  }
  assert.equal((await fetch(`${baseUrl}/api/points/check-in`, { method: 'POST' })).status, 401)
})
