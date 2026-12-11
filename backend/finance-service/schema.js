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

    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      target_cents INTEGER NOT NULL CHECK (target_cents > 0),
      saved_cents INTEGER NOT NULL DEFAULT 0 CHECK (saved_cents >= 0),
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS goals_user_idx ON goals(user_id, id);

    -- Every point a user earns is one row here. Total points = the sum.
    -- "day" is the user's local day (used for daily caps and streaks).
    CREATE TABLE IF NOT EXISTS point_events (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK (
        kind IN ('transaction', 'check_in', 'contribution', 'goal_completed', 'streak_bonus')
      ),
      points INTEGER NOT NULL CHECK (points > 0),
      day TEXT NOT NULL,
      ref_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS point_events_user_idx ON point_events(user_id, day);

    -- Safety nets: one check-in per user per day, one completion bonus per goal.
    CREATE UNIQUE INDEX IF NOT EXISTS point_events_check_in_once
      ON point_events(user_id, day) WHERE kind = 'check_in';
    CREATE UNIQUE INDEX IF NOT EXISTS point_events_goal_completed_once
      ON point_events(user_id, ref_id) WHERE kind = 'goal_completed';
  `)

  seedTransactionCategories(database)
}
