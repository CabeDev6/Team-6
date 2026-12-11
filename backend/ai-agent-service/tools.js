const FINANCE_URL = process.env.FINANCE_SERVICE_URL || 'http://localhost:4001';
const SERVICE_API_KEY = process.env.SERVICE_API_KEY || 'secret-finance-key';

async function callFinance(path) {
    const res = await fetch(`${FINANCE_URL}${path}`, {
        headers: { 'x-api-key': SERVICE_API_KEY },
    });
    if (!res.ok) throw new Error(`Finance service returned ${res.status} on ${path}`);
    return res.json();
}

export const toolSchemas = [
    //get transaction schema
    {
        type: 'function',
        function: {
            name: 'getTransactions',
            description: 'Get users deposts and withdrawals with optional type filtering.',
            parameters: {
                type: 'object',
                properties: {
                    type: { type: 'string', enum: ['deposit', 'withdrawal'] },

                },
            },
        },
    },
    //get goals schema
    {
        type: 'function',
        function: {
            name: 'getGoals',
            description: 'Get all user savings goals, targeted amounts, progress towards the goal and their deadlines for the goals.',
            parameters: { type: 'object', properties: {} },
        },
    },
    //get points schema
    {
        type: 'function',
        function: {
            name: 'getPoints',
            description: 'Get the users points, level, and achievements',
            parameters: { type: 'object', properties: {} },
        },
    },
];

export const toolHandlers = {
    getTransactions: async ({ type } = {}) => {
        const filter = type ? `?type=${encodeURIComponent(type)}` : '';
        return callFinance(`/transactions${filter}`);
    },
    getGoals: async () => callFinance('/goals'),
    getPoints: async () => callFinance('/points'),
};