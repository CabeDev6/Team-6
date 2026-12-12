import { Groq } from "groq-sdk";
import { toolSchemas, toolHandlers } from './tools.js';

const MAX_STEPS = 5;

function validateOutput(obj) {
    return (
        //check obj exists
        obj &&
        //check that summary is string
        typeof obj.summary === 'string' &&
        //check that recommendations is an array
        Array.isArray(obj.recommendations) &&
        //check that every recommendation is titled with a string and has an action that is a string.
        obj.recommendations.every(
            (rec) => typeof rec.title === 'string' && typeof rec.action === 'string'
        )
    );
}

export async function runAgent(userGoal, userId = '1') {
    if (process.env.AI_MODE === 'mock') {
        return {
            summary: `Mock savings plan for goal: "${userGoal}". You are on track to meet your goal if you cancel $25/mo worth of subscriptions!`,
            recommendations: [
                //mock rec 1
                {
                    title: 'Boost your highest goal.',
                    action: 'Set up auto deposits for $50 every pay period to earn a boost in points!',
                    relatedGoalId: 'goal_1',
                },
                //mock rec 2
                {
                    title: 'Cut unnecessary spending.',
                    action: 'Spend less on take out whenever you can. $50/week on quick food adds up fast!',
                    relatedGoalId: null,
                },
            ],
            toolsUsed: [
                { tool: 'getTransactions', args: {} },
                { tool: 'getGoals', args: {} },
            ],
            aiGenerated: true,
        };
    }

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
    const toolsUsed = [];

    const messages = [
        {
            role: 'system',
            content: 'You are a personal financial advisor/mentor. Always use the tools provided to you to inspect the real goals, transactions, and points of the user before giving any guidance. Never invent new IDs or transaction amounts. After analyzing the users data from the tools, reply ONLY with valid JSON matching: {"summary": string, "recommendations": [{"title": string, "action": string, "relatedGoalId": string|null}]}.',
        },
        { role: 'user', content: userGoal },
    ];

    for (let step = 0; step < MAX_STEPS; step++) {
        const completion = await groq.chat.completions.create({ model, messages, tools: toolSchemas, tool_choice: 'auto', });
        const msg = completion.choices[0].message;
        messages.push(msg);

        if (!msg.tool_calls || msg.tool_calls.length === 0) {
            const raw = (msg.content || '').replace(/```json|```/g, '').trim();
            const start = raw.indexOf('{');
            const end = raw.lastIndexOf('}');
            if (start === -1 || end === -1) {
                throw new Error(`Model did not return JSON: ${raw.slice(0, 120)}`);
            }
            const parsedMsg = JSON.parse(raw.slice(start, end + 1));
            if (!validateOutput(parsedMsg)) {
                throw new Error('AI output did not pass validation.');
            }
            return { ...parsedMsg, toolsUsed, aiGenerated: true };
        }

        for (const call of msg.tool_calls) {
            const name = call.function.name;
            const args = JSON.parse(call.function.arguments || '{}');
            toolsUsed.push({ tool: name, args });

            const handler = toolHandlers[name];
            const result = handler ? await handler(args, userId) : { error: `Unknown tool: "${name}" used.` };

            messages.push({
                role: 'tool',
                tool_call_id: call.id,
                content: JSON.stringify(result),
            });
        }
    }


    throw new Error('Agent exceeded max allowed tool call steps.');
}