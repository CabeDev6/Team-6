export const DEFAULT_CATEGORIES = {
  spending: [
    'Groceries',
    'Dining',
    'Housing',
    'Utilities',
    'Transportation',
    'Healthcare',
    'Entertainment',
    'Shopping',
    'Education',
    'Other',
  ],
  income: ['Salary', 'Freelance', 'Gift', 'Investment', 'Refund', 'Other'],
}

export function seedTransactionCategories(database) {
  const insertCategory = database.prepare(`
    INSERT INTO transaction_categories (type, name)
    VALUES (?, ?)
    ON CONFLICT(type, name) DO NOTHING
  `)

  for (const [type, categories] of Object.entries(DEFAULT_CATEGORIES)) {
    for (const category of categories) {
      insertCategory.run(type, category)
    }
  }
}
