import express from 'express';
import cors from 'cors';
import { resolve } from 'node:path';
import { openDatabase, accounts } from './accounts.js';
import { loadStorage } from './object-storage.js';
import { workspaceRoutes } from './workspace.js';
import { AIError, completeChat, readAIConfig } from './ai.js';
import { conversionRouter, readConversionConfig } from './conversions.js';
export { readAIConfig } from './ai.js';

function validMessages(messages) {
  return Array.isArray(messages) && messages.length > 0 && messages.length <= 40 &&
    messages.every(message => message && ['user', 'assistant'].includes(message.role) &&
      typeof message.content === 'string' && message.content.trim().length > 0 && message.content.length <= 12_000) &&
    messages.at(-1).role === 'user';
}

export function createApp({ config = readAIConfig(), fetchAI = fetch, now = () => new Date(), conversionConfig = readConversionConfig(), fetchConversion = fetch, directory = resolve('.echoai'), storage = loadStorage(directory), origins = ['http://localhost:3000', 'http://127.0.0.1:3000'] } = {}) {
  const app = express();
  const db = openDatabase(directory);
  app.locals.db = db;
  const auth = accounts(db);
  app.disable('x-powered-by');
  const allowedOrigins = new Set(origins);
  app.use((req, res, next) => {
    if (req.headers.origin && !allowedOrigins.has(req.headers.origin)) {
      return res.status(403).json({ error: 'This origin is not allowed.' });
    }
    next();
  });
  app.use(cors({ origin: [...allowedOrigins] }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api/auth', auth.router);
  // Only the binary conversion POST can run without an account. The router
  // accepts the original bytes, never a file ID or path into another workspace.
  app.use('/api/conversions', (req, res, next) => {
    if (req.method !== 'POST') return auth.authenticate(req, res, next);
    req.user = auth.read(req);
    next();
  }, conversionRouter({ config: conversionConfig, fetchProvider: fetchConversion }));
  app.use('/api', auth.authenticate, workspaceRoutes(db, directory, storage));
  app.use(express.json({ limit: '128kb' }));

  app.get('/', (_req, res) => res.json({ status: 'ok', message: 'EchoAI backend is running', routes: ['/api/chat', '/api/ai/status'] }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/ai/status', (_req, res) => res.json({ configured: Boolean(config.apiKey), model: config.model, fallbackModel: config.fallbackModel, freeOnly: config.freeOnly }));

  app.post('/api/chat', async (req, res) => {
    if (!validMessages(req.body?.messages)) {
      return res.status(400).json({ error: 'Send 1–40 user/assistant messages, up to 12,000 characters each, ending with a user message.' });
    }
    if (!config.apiKey) {
      return res.status(503).json({ error: 'AI is not connected yet. Add AI_API_KEY to the local .env file and restart the backend.' });
    }

    try {
      return res.json(await completeChat(req.body.messages, { config, fetchAI, now: now() }));
    } catch (error) {
      return res.status(error instanceof AIError ? error.status : 502).json({ error: error instanceof AIError ? error.message : 'Unable to reach the AI provider. Please try again later.' });
    }
  });

  app.use((error, _req, res, _next) => {
    const tooLarge = error.type === 'entity.too.large';
    const badJson = error.type === 'entity.parse.failed';
    res.status(tooLarge ? 413 : badJson ? 400 : 500).json({ error: tooLarge ? 'The request is too large.' : badJson ? 'Invalid JSON request.' : 'The server could not complete the request.' });
  });
  return app;
}
