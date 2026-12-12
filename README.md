# Team-6

UWT Autumn 2026 TCSS460 Team-6 Project repository.

## Run locally

From the repository root, install dependencies and start the frontend, authentication
service, and finance service:

```sh
npm install
npm run dev
```

Vite prints the local URL when it is ready. The authentication service listens on port
`3001`; the finance service listens on port `3002`. Vite proxies authentication
requests to the first service and transaction requests to the finance service.

The authentication service requires Node.js 22.13 or newer. It stores accounts and
sessions in `backend/auth-service/data/mintage.sqlite` by default; set `DB_PATH` to use
a different SQLite file. Passwords are hashed before storage, and the API uses
HTTP-only session cookies.

The current account endpoints are:

- `POST /api/auth/register` - create an account and sign in
- `POST /api/auth/login` - sign in
- `POST /api/auth/logout` - sign out
- `GET /api/auth/me` - get the signed-in user

## Transactions

The finance service stores transactions in the same SQLite database as accounts and
associates each transaction with the signed-in user. Both services use
`backend/auth-service/data/mintage.sqlite` by default; set `DB_PATH` for both services
to use a different file (relative paths are resolved from the repository root). All
transaction endpoints require an authenticated session.

- `GET /api/transactions/categories` - get the available spending and income categories
- `GET /api/transactions` - list the signed-in user's transactions, newest first
- `POST /api/transactions` - record a transaction

Example request:

```json
{
  "amountCents": 1250,
  "type": "spending",
  "category": "Groceries",
  "occurredAt": "2026-12-09T17:00:00-08:00",
  "notes": "Weekly groceries"
}
```

`amountCents` is a positive integer in USD cents; for example, `$12.50` is `1250`.
The `type` must be `spending` or `income`. `occurredAt` must be an ISO 8601 date-time
with a timezone; it is stored in UTC. Notes are optional and limited to 1000 characters.

Default spending categories: Groceries, Dining, Housing, Utilities, Transportation,
Healthcare, Entertainment, Shopping, Education, and Other.

Default income categories: Salary, Freelance, Gift, Investment, Refund, and Other.

This first version supports recording and listing transactions; editing and deleting
transactions are not implemented yet.

## AI Use and Contributions

The project team defined the initial scope: SQLite-backed account registration
and sign-in first, transaction features later, and a simple local workflow using
`npm install` and `npm run dev`.

GitHub Copilot assisted with drafting and revising the SQLite schema, authentication
and transaction APIs, validation, frontend authentication and transaction-form
integration, dashboard styling and responsive layout, and setup documentation. The
project team is responsible for understanding, reviewing, testing, and maintaining
the submitted code. Gemini helped caleb write a quick last minute frontend implementation for the AI service functionality.
