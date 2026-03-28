import { Router, Request, Response } from 'express';
import axios from 'axios';
import crypto from 'crypto';
import { Database } from '../../../gateway/src/Database';
import { logger } from '../../../gateway/src/Logger';

const router = Router();
const db     = new Database();

const COINBASE_API   = 'https://api.commerce.coinbase.com';
const COINBASE_KEY   = process.env.COINBASE_COMMERCE_API_KEY!;
const COINBASE_WH    = process.env.COINBASE_COMMERCE_WEBHOOK_SECRET!;

// ─── Create Crypto Checkout (B2B top-up) ─────────────────────────────────────

/**
 * POST /v1/checkout/crypto
 * Body: { customerId, amountUsd }
 * Creates a Coinbase Commerce charge — returns hosted_url for payment.
 * Accepts: USDC, ETH, SOL, BTC (Coinbase handles all conversions).
 */
router.post('/crypto', async (req: Request, res: Response) => {
  const { customerId, amountUsd } = req.body;

  if (!customerId || !amountUsd || amountUsd < 5) {
    return res.status(400).json({ error: 'customerId and amountUsd (min $5) required' });
  }

  const customer = await db.getCustomer(customerId);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  try {
    const res2 = await axios.post(
      `${COINBASE_API}/charges`,
      {
        name:        'NodeAura API Credits',
        description: `Top up $${amountUsd} USD for API usage`,
        pricing_type: 'fixed_price',
        local_price: { amount: amountUsd.toFixed(2), currency: 'USD' },
        metadata: {
          nodeaura_customer_id: customerId,
          amount_usd:           amountUsd,
        },
        redirect_url: `https://nodeaura.io/dashboard?topup=success`,
        cancel_url:   `https://nodeaura.io/dashboard?topup=cancelled`,
      },
      {
        headers: {
          'X-CC-Api-Key':  COINBASE_KEY,
          'X-CC-Version':  '2018-03-22',
          'Content-Type':  'application/json',
        },
      }
    );

    const charge = res2.data.data;
    logger.info('crypto_checkout_created', { customerId, amountUsd, chargeId: charge.id });

    res.json({
      chargeId:    charge.id,
      hostedUrl:   charge.hosted_url,
      expiresAt:   charge.expires_at,
      acceptedCoins: ['USDC', 'ETH', 'SOL', 'BTC', 'DAI'],
    });
  } catch (err: any) {
    logger.error('coinbase_charge_failed', { err: err.response?.data || err.message });
    res.status(502).json({ error: 'Failed to create crypto checkout' });
  }
});

// ─── Coinbase Commerce Webhook ────────────────────────────────────────────────

/**
 * POST /webhooks/coinbase
 * Coinbase sends this when payment is confirmed.
 * We verify the signature and credit the customer balance.
 */
router.post('/webhooks/coinbase', async (req: Request, res: Response) => {
  const sig  = req.headers['x-cc-webhook-signature'] as string;
  const body = (req as any).rawBody as Buffer;

  if (!body || !sig) return res.status(400).json({ error: 'Missing signature' });

  // Verify HMAC-SHA256 signature
  const expected = crypto
    .createHmac('sha256', COINBASE_WH)
    .update(body)
    .digest('hex');

  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    logger.warn('coinbase_webhook_invalid_sig');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  let event: any;
  try { event = JSON.parse(body.toString()); } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
  }

  const type     = event.event?.type;
  const meta     = event.event?.data?.metadata ?? {};
  const customerId = meta.nodeaura_customer_id;
  const amountUsd  = parseFloat(meta.amount_usd ?? '0');

  if (type === 'charge:confirmed' && customerId && amountUsd > 0) {
    await db.pool.query(
      'UPDATE customers SET balance_usd = balance_usd + $1 WHERE customer_id = $2',
      [amountUsd, customerId]
    );
    logger.info('crypto_topup_confirmed', { customerId, amountUsd, type });
  } else if (type === 'charge:failed' || type === 'charge:expired') {
    logger.warn('crypto_charge_failed', { customerId, type });
  }

  res.json({ received: true });
});

export default router;
