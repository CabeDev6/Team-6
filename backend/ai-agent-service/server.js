import express from 'express';
import dotenv from 'dotenv';
import path from 'path';

import { fileURLToPath } from 'url';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import { runAgent } from './agent.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = express();
const PORT = process.env.AI_AGENT_PORT || 4002;
const SERVICE_API_KEY = process.env.SERVICE_API_KEY || 'secret-finance-key';

app.use(express.json());

try {
    const swaggerDoc = YAML.load(path.join(__dirname, 'openapi.yaml'));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));
} catch {
    console.warn('ai-agent-service/openapi.yaml not found... /doc path disabled');
}

app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'ai-agent-service', mode: process.env.AI_MODE || 'live' });
});

app.use((req, res, next) => {
    if (req.headers['x-api-key'] !== SERVICE_API_KEY) {
        return res.status(401).json({ error: 'Unauthorized: Missing or invalid api key.' });
    }
    next();
});

app.post('/coach', async (req, res) => {
    const { goal } = req.body || {};

    if (!goal || typeof goal !== 'string' || goal.trim().length < 3 || goal.length > 500) {
        return res.status(400).json({ error: 'Please provide a goal between 3 and 500 characters in length.' });
    }

    const userId = req.headers['x-user-id'] || '1';

    try {
        const result = await runAgent(goal.trim(), userId);
        return res.json(result);
    } catch (error) {
        console.error('AI Coach error:', error)
        if (error?.status == 429) {
            return res.status(429).json({ error: 'AI rate limit reached. Please wait 30 seconds and try again.' });
        }
        return res.status(503).json({ error: 'The AI assistant is not available.' });
    }
});

app.listen(PORT, () => {
    console.log(`AI Agent Service running on http://localhost:${PORT}`);
});