import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load .env from root directory - try multiple paths
const envPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), '../../.env'),
  '/Users/soloking/NodeAura/.env'
];

let envLoaded = false;
for (const envPath of envPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    envLoaded = true;
    break;
  }
}

if (!envLoaded) {
  console.warn('[WARN] .env file not found in any expected location');
}

import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import cors from 'cors';
import Stripe from 'stripe';
import { z } from 'zod';
import { Database } from '../../gateway/src/Database';
import { NodePoolManager } from '../../gateway/src/NodePoolManager';
import { ProxyRouter } from '../../gateway/src/ProxyRouter';
import { IpVerifier } from '../../gateway/src/IpVerifier';
import { logger } from '../../gateway/src/Logger';
import { authenticate } from './middleware/authenticate';
import { billingMiddleware } from './middleware/billing';
import checkoutRouter from './routes/checkout';
import labelingRouter, { setLabelingQueue } from './routes/labeling';
import { LabelingQueue } from '../../gateway/src/LabelingQueue';

const app = express();
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '512kb' }));

// Global rate limit
app.use(rateLimit({ windowMs: 60_000, max: 2000, standardHeaders: true, legacyHeaders: false }));

// Per-API-key rate limit
const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 1000,
  keyGenerator: (req) => (req.headers['x-api-key'] as string) || req.ip || 'unknown',
  message: { error: 'Rate limit exceeded. Max 1000 requests/minute.' },
});

const db            = new Database();
const ipVerifier    = new IpVerifier(process.env.IPQS_API_KEY!);
const nodePool      = new NodePoolManager(db, ipVerifier);
const proxyRouter   = new ProxyRouter(nodePool, db);
const labelingQueue = new LabelingQueue(db);
setLabelingQueue(labelingQueue);

// Capture raw body for Coinbase webhook signature verification
app.use('/webhooks/coinbase', express.raw({ type: 'application/json' }), (req, _res, next) => {
  (req as any).rawBody = req.body;
  next();
});

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => logger.info('api_request', {
    method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start,
  }));
  next();
});

// ─── Proxy Endpoint ───────────────────────────────────────────────────────────

const proxySchema = z.object({
  url: z.string().url(),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD']).default('GET'),
  headers: z.record(z.string()).default({}),
  body: z.string().optional(),
  country: z.string().length(2).optional(),
});

app.post('/v1/proxy', apiLimiter, authenticate, billingMiddleware, async (req, res) => {
  const parsed = proxySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
  }
  const { url, method, headers, body, country } = parsed.data;

  try {
    const result = await proxyRouter.route({
      customerId: req.customer.customer_id,
      targetUrl: url, method, headers, body, country,
    });
    const gbUsed = result.bytesTransferred / (1024 ** 3);
    const cost = gbUsed * getPricePerGb(req.customer.plan);
    await db.billCustomer(req.customer.customer_id, cost, result.bytesTransferred);

    res.json({
      success: true,
      status: result.status,
      headers: result.headers,
      body: result.body,
      meta: {
        nodeId: result.nodeId,
        latencyMs: result.latencyMs,
        bytesTransferred: result.bytesTransferred,
        costUsd: parseFloat(cost.toFixed(8)),
      },
    });
  } catch (err: any) {
    logger.error('proxy_error', { err: err.message, customerId: req.customer.customer_id });
    res.status(503).json({ error: err.message });
  }
});

// ─── Customer Routes ──────────────────────────────────────────────────────────

app.get('/v1/usage', authenticate, async (req, res) => {
  const stats = await db.getCustomerUsage(req.customer.customer_id);
  res.json(stats);
});

app.get('/v1/balance', authenticate, async (req, res) => {
  const customer = await db.getCustomer(req.customer.customer_id);
  res.json({ balanceUsd: customer.balance_usd, plan: customer.plan });
});

// ─── Admin Routes (internal IP only) ─────────────────────────────────────────

const adminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const providedKey = req.headers['x-admin-key'];
  const expectedKey = process.env.ADMIN_SECRET_KEY;

  // CRITICAL: Admin authentication is required
  // Both provided key and expected key must be present and match
  if (!expectedKey) {
    console.error('[CRITICAL] ADMIN_SECRET_KEY not set in environment!');
    return res.status(500).json({ error: 'Admin authentication not configured' });
  }

  if (!providedKey || providedKey !== expectedKey) {
    logger.warn('admin_auth_failed', {
      provided: !!providedKey,
      endpoint: req.path,
      ip: req.ip
    });
    return res.status(403).json({ error: 'Invalid or missing admin key' });
  }

  next();
};

// Create B2B customer
app.post('/admin/customers', adminAuth, async (req, res) => {
  const { name, email, plan = 'starter', initialBalanceUsd = 0 } = req.body;
  if (!name || !email) return res.status(400).json({ error: 'name and email required' });

  const crypto = require('crypto');
  const bcrypt = require('bcrypt');
  const rawKey = `nodeaura_${crypto.randomBytes(24).toString('hex')}`;
  const hash = await bcrypt.hash(rawKey, 10);
  const customerId = `cust_${crypto.randomBytes(8).toString('hex')}`;

  await db.pool.query(
    `INSERT INTO customers (customer_id, name, email, api_key_hash, plan, balance_usd)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [customerId, name, email, hash, plan, initialBalanceUsd]
  );

  res.json({ customerId, apiKey: rawKey, plan, email });
  logger.info('customer_created', { customerId, email, plan });
});

// Top up customer balance
app.post('/admin/customers/:id/topup', adminAuth, async (req, res) => {
  const { amount } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount' });
  await db.pool.query('UPDATE customers SET balance_usd=balance_usd+$1 WHERE customer_id=$2', [amount, req.params.id]);
  res.json({ success: true });
});

// ─── Checkout Routes (Coinbase Commerce) ──────────────────────────────────────

app.use('/v1/checkout', checkoutRouter);
app.use('/webhooks/coinbase', checkoutRouter); // webhook sub-route

// ─── Labeling Routes (B2B) ────────────────────────────────────────────────────

app.use('/v1/labeling', authenticate, labelingRouter);

// ─── Node Routes (called by mobile app) ──────────────────────────────────────

// Update payout settings
app.post('/v1/node/payout', async (req, res) => {
  const { nodeId, method, destination } = req.body;
  if (!nodeId || !method || !destination) return res.status(400).json({ error: 'Missing fields' });
  await db.updatePayoutSettings(nodeId, method, destination);
  res.json({ success: true });
});

// Get node earnings summary
app.get('/v1/node/earnings/:nodeId', async (req, res) => {
  const [earnings, today] = await Promise.all([
    db.getNodeEarnings(req.params.nodeId),
    db.getNodeTodayEarnings(req.params.nodeId),
  ]);
  res.json({
    total_usdc:   earnings?.total_usdc ?? '0',
    today_usdc:   today?.today_usdc ?? '0',
    pending_usdc: earnings?.pending_usdc ?? '0',
  });
});

// Get next labeling task for a node
app.get('/v1/node/tasks/next', async (req, res) => {
  const tasks = await db.getOpenLabelingTasks(1);
  res.json({ task: tasks[0] ? {
    taskId:      tasks[0].task_id,
    type:        tasks[0].task_type,
    payload:     tasks[0].payload,
    payoutUsdc:  parseInt(tasks[0].payout_usdc),
  } : null });
});

// Submit task response from node
app.post('/v1/node/tasks/respond', async (req, res) => {
  const { nodeId, taskId, answer } = req.body;
  if (!nodeId || !taskId || !answer) return res.status(400).json({ error: 'Missing fields' });
  const payout = await labelingQueue.handleResponse(nodeId, taskId, answer);
  res.json({ success: true, earningsUsdc: payout });
});

// ─── Public Routes ────────────────────────────────────────────────────────────

app.get('/v1/network/stats', async (req, res) => {
  const stats = await db.getNetworkStats();
  res.json(stats);
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0' });
});

// ─── Stripe Webhook ───────────────────────────────────────────────────────────

app.post('/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return res.json({ received: true });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'] as string, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err: any) {
    logger.warn('stripe_webhook_invalid', { err: err.message });
    return res.status(400).json({ error: err.message });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    const customerId = session.metadata?.nodeaura_customer_id;
    const amountUsd = (session.amount_total || 0) / 100;
    if (customerId && amountUsd > 0) {
      await db.pool.query('UPDATE customers SET balance_usd=balance_usd+$1 WHERE customer_id=$2', [amountUsd, customerId]);
      logger.info('customer_topped_up', { customerId, amountUsd });
    }
  }

  res.json({ received: true });
});

// ─── Error Handler ────────────────────────────────────────────────────────────

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('api_error', { err: err.message });
  res.status(500).json({ error: 'Internal server error' });
});

function getPricePerGb(plan: string): number {
  return ({ starter: 4.0, growth: 3.0, enterprise: 2.0 } as Record<string, number>)[plan] ?? 4.0;
}

// Extend type
declare global {
  namespace Express {
    interface Request { customer: any; pool?: any; }
  }
}

async function start() {
  await db.migrate();
  const PORT = parseInt(process.env.API_PORT || '3002');
  app.listen(PORT, () => logger.info('api_started', { port: PORT }));
}

start().catch(err => {
  logger.error('api_startup_failed', { err: err.message });
  process.exit(1);
});
