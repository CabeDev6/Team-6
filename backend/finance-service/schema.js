import { seedTransactionCategories } from './transactions/categories.js'

// Creates this service's tables. Used by server.js and by the tests.
// user_id is just a number: users live in the auth service's database, not here.
export function initSchema(database) {
  database.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS transaction_categories (
      id INTEGER PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('spending', 'income')),
      name TEXT NOT NULL COLLATE NOCASE,
      UNIQUE (type, name),
      UNIQUE (id, type)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('spending', 'income')),
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      occurred_at TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id, type)
        REFERENCES transaction_categories(id, type)
    );

    CREATE INDEX IF NOT EXISTS transactions_user_date_idx
      ON transactions(user_id, occurred_at DESC, id DESC);
  `)

  seedTransactionCategories(database)
}
