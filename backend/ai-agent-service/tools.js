async function callFinance(path, userId = '1') {
    const FINANCE_URL = process.env.FINANCE_SERVICE_URL || 'http://localhost:3002';
    const SERVICE_API_KEY = process.env.SERVICE_API_KEY || 'secret-finance-key';

    const res = await fetch(`${FINANCE_URL}${path}`, {
        headers: {
            'x-api-key': SERVICE_API_KEY,
            'x-user-id': String(userId),
        },
    });
    if (!res.ok) throw new Error(`Finance service returned ${res.status} on ${path}`);
    return res.json();
}

export const toolSchemas = [
    // get transactions schema
    {
        type: 'function',
        function: {
            name: 'getTransactions',
            description: 'Get user spending and income transactions with optional type filtering.',
            parameters: {
                type: 'object',
                properties: {
                    type: { type: 'string', enum: ['spending', 'income'] },
                },
            },
        },
    },
    // get goals schema
    {
        type: 'function',
        function: {
            name: 'getGoals',
            description: 'Get all user savings goals, targeted amounts, progress towards the goal, and their deadlines.',
            parameters: { type: 'object', properties: {} },
        },
    },
    // get points schema
    {
        type: 'function',
        function: {
            name: 'getPoints',
            description: 'Get the user points, level, and achievements.',
            parameters: { type: 'object', properties: {} },
        },
    },
];

export const toolHandlers = {
    getTransactions: async ({ type } = {}, userId = '1') => {
        const filter = type ? `?type=${encodeURIComponent(type)}` : '';
        return callFinance(`/api/transactions${filter}`, userId);
    },
    getGoals: async (_args, userId = '1') => callFinance('/api/goals', userId),
    getPoints: async (_args, userId = '1') => callFinance('/api/points', userId),
};