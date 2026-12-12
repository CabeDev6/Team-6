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
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';


const SERVICES = {
    ai: process.env.AI_AGENT_SERVICE_URL || 'http://localhost:4002',
    finance: process.env.FINANCE_SERVICE_URL || 'http://localhost:3002',
    auth: process.env.AUTH_SERVICE_URL || 'http://localhost:3001'
}

app.use(cors({ origin: FRONTEND_URL, credentials: true }));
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
            'x-api-key': SERVICE_API_KEY,
            ...FRONTEND_URL(req.headers.cookie ? { cookie: req.headers.cookie } : {}),
            ...FRONTEND_URL(userId ? { 'x-user-id': userId } : {})
        },
    };

    if (!['GET', 'HEAD'].includes(req.method) && req.body && Object.keys(req.body).length > 0) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(req.body);
    }

    try {
        const upstream = await fetch(url, options);
        const setCookies = upstream.headers.getSetCookie?.() || [];
        if (setCookies.length > 0) {
            res.setHeader('set-cookie', setCookies);
        }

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

//resolve the user's ID from auth-service using the browser's cookie
async function resolveUserId(req) {
    if (!req.headers.cookie) return null;
    try {
        const r = await fetch(`${SERVICES.auth}/api/auth/me`, {
            headers: { cookie: req.headers.cookie },
        });
        if (!r.ok) return null;
        const data = await r.json();
        return data?.user?.id ? String(data.user.id) : null;
    } catch {
        return null;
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
app.post('/api/assistant/coach', async (req, res) => {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(401).json({ error: 'Please log in to use the AI Coach.' });
    return proxyRequest(req, res, 'ai', SERVICES.ai, '/coach', userId);
})

//finance service routes
// finance service routes
app.use(['/api/transactions', '/api/goals', '/api/points'], async (req, res) => {
    const userId = await resolveUserId(req);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    const targetPath = `${req.baseUrl}${req.path === '/' ? '' : req.path}`;
    return proxyRequest(req, res, 'finance', SERVICES.finance, targetPath, userId);
});

//auth route
app.use('/api/auth', (req, res) => {
    const targetPath = `${req.baseUrl}${req.path === '/' ? '' : req.path}`;
    return proxyRequest(req, res, 'auth', SERVICES.auth, targetPath);
});

//invalid route
app.use('/api', (req, res) => {
    res.status(404).json({ error: `Route of ${req.method} ${req.originalUrl} not found.` });
});

app.listen(PORT, () => {
    console.log(`API Gateway running on http://localhost:${PORT}`);
});