import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = express();
const PORT = process.env.GATEWAY_PORT || 3000;
const SERVICE_API_KEY = process.env.SERVICE_API_KEY || 'secret-finance-key';

const SERVICES = {
    ai: process.env.AI_AGENT_SERVICE_URL || 'http://localhost:4002',
    finance: process.env.FINANCE_SERVICE_URL || 'http://localhost:3002',
    //3rd service if time
}

app.use(cors());
app.use(express.json());

try {
    const swaggerDoc = YAML.load(path.join(__dirname, 'openapi.yaml'));
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDoc));
} catch {
    console.warn('api-gateway/openapi.yaml not found... /docs disabled');
}

async function proxyRequest(req, res, serviceName, targetBaseUrl, targetPath) {
    const queryIndex = req.originalUrl.indexOf('?');
    const queryString = queryIndex !== -1 ? req.originalUrl.slice(queryIndex) : '';
    const url = `${targetBaseUrl}${targetPath}${queryString}`;

    const options = {
        method: req.method,
        headers: {
            'x-api-key': SERVICE_API_KEY
        },
    };

    if (!['GET', 'HEAD'].includes(req.method) && req.body && Object.keys(req.body).length > 0) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(req.body);
    }

    try {
        const upstream = await fetch(url, options);

        //204 No Content
        if (upstream.status === 204) {
            return res.status(204).end();
        }
        const contentType = upstream.headers.get('content-type') || '';

        if (contentType.includes('application/json')) {
            const data = await upstream.json();
            return res.status(upstream.status).json(data);
        }

        const text = await upstream.text();
        return res.status(upstream.status).send(text);
    } catch (error) {
        console.error(`Gateway couldnt reach ${serviceName} at (${url}):`, error.message);
        return res.status(502).json({
            error: `The API Gateway could not reach the service: ${serviceName}.`,
        });
    }
}

app.get('/api/health', async (req, res) => {
    const statuses = {};
    let allStatsUp = true;

    await Promise.all(
        Object.entries(SERVICES).map(async ([name, baseUrl]) => {
            try {
                const r = await fetch(`${baseUrl}/health`);
                statuses[name] = r.ok ? 'up' : 'down';
                if (!r.ok) allStatsUp = false;
            } catch {
                statuses[name] = 'down';
                allStatsUp = false;
            }
        })
    );

    return res.status(allStatsUp ? 200 : 503).json({
        gateway: 'up',
        services: statuses
    });
});

//ai service route
app.post('/api/assistant/coach', (req, res) => proxyRequest(req, res, 'ai', SERVICES.ai, '/coach'));

//finance service routes
app.all('/api/transactions', (req, res) => proxyRequest(req, res, 'finance', SERVICES.finance, '/api/transactions'));
app.all('/api/transactions/:id', (req, res) => proxyRequest(req, res, 'finance', SERVICES.finance, `/api/transactions/${req.params.id}`));
app.all('/api/goals', (req, res) => proxyRequest(req, res, 'finance', SERVICES.finance, '/goals'));
app.all('/api/goals/:id', (req, res) => proxyRequest(req, res, 'finance', SERVICES.finance, `/goals/${req.params.id}`));
app.all('/api/points', (req, res) => proxyRequest(req, res, 'finance', SERVICES.finance, '/points'));

//invalid route
app.use('/api', (req, res) => {
    res.status(404).json({ error: `Route of ${req.method} ${req.originalUrl} not found.` });
});

app.listen(PORT, () => {
    console.log(`API Gateway running on http://localhost:${PORT}`);
});