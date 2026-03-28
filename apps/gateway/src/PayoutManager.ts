import axios from 'axios';
import { Database } from './Database';
import { logger } from './Logger';

interface OffChainPayout {
  nodeId: string;
  usdc:   number;   // 6-decimal units
  method: string;
  dest:   string;
}

/**
 * Handles off-chain payouts:
 *   paypal   → PayPal Payouts API (batch)
 *   upi      → Razorpay X Payout API (instant, India)
 *   giftcard → Runa.io API (Amazon/Flipkart vouchers by email)
 */
export class PayoutManager {
  constructor(private db: Database) {}

  async processOffChainPayouts(
    epochId: number,
    payouts: OffChainPayout[]
  ) {
    const grouped = this.groupByMethod(payouts);

    const results = await Promise.allSettled([
      grouped.paypal.length   > 0 ? this.sendPayPalBatch(epochId, grouped.paypal)   : Promise.resolve(),
      grouped.upi.length      > 0 ? this.sendUpiPayouts(epochId, grouped.upi)        : Promise.resolve(),
      grouped.giftcard.length > 0 ? this.sendGiftCards(epochId, grouped.giftcard)    : Promise.resolve(),
    ]);

    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        const method = ['paypal', 'upi', 'giftcard'][i];
        logger.error('payout_method_failed', { epochId, method, err: r.reason?.message });
      }
    });
  }

  // ─── PayPal Payouts API ───────────────────────────────────────────────────

  private async sendPayPalBatch(epochId: number, payouts: OffChainPayout[]) {
    const token = await this.getPayPalToken();

    // Convert 6-decimal USDC to USD string (e.g. 1500000 → "1.50")
    const items = payouts.map((p, i) => ({
      sender_batch_id: `nodeaura_epoch${epochId}_${i}`,
      recipient_type:  'EMAIL',
      amount: {
        value:    (p.usdc / 1_000_000).toFixed(2),
        currency: 'USD',
      },
      receiver:   p.dest,
      note:       `NodeAura Epoch #${epochId} earnings`,
      sender_item_id: `${epochId}_${p.nodeId}`,
    }));

    const res = await axios.post(
      `${this.paypalBase()}/v1/payments/payouts`,
      {
        sender_batch_header: {
          sender_batch_id: `nodeaura_epoch${epochId}_${Date.now()}`,
          email_subject:   'NodeAura Earnings Payout',
          email_message:   `Your NodeAura earnings for epoch #${epochId} have been sent!`,
        },
        items,
      },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
    );

    const batchId = res.data.batch_header?.payout_batch_id;
    logger.info('paypal_batch_sent', { epochId, batchId, count: items.length });

    // Record payouts in DB
    for (const p of payouts) {
      await this.db.recordNodePayout(epochId, p.nodeId, p.usdc, 'paypal', batchId);
    }
  }

  private async getPayPalToken(): Promise<string> {
    const res = await axios.post(
      `${this.paypalBase()}/v1/oauth2/token`,
      'grant_type=client_credentials',
      {
        auth: {
          username: process.env.PAYPAL_CLIENT_ID!,
          password: process.env.PAYPAL_CLIENT_SECRET!,
        },
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }
    );
    return res.data.access_token;
  }

  private paypalBase() {
    return process.env.NODE_ENV === 'production'
      ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com';
  }

  // ─── Razorpay X — UPI / Bank (India) ─────────────────────────────────────

  private fxRateCache = { rate: 83, updatedAt: 0 };

  private async getLiveUsdToInrRate(): Promise<number> {
    // Cache for 1 hour to avoid excessive API calls
    const now = Date.now();
    if (now - this.fxRateCache.updatedAt < 3600_000) {
      return this.fxRateCache.rate;
    }

    try {
      // Using exchangerate-api.com free tier (1500 req/month)
      const res = await axios.get('https://api.exchangerate-api.com/v4/latest/USD');
      const rate = res.data.rates?.INR || 83;
      this.fxRateCache = { rate, updatedAt: now };
      return rate;
    } catch (err) {
      logger.warn('fx_rate_fetch_failed', { err: (err as any).message, fallback: 83 });
      // Fallback to cached rate if API fails
      return this.fxRateCache.rate;
    }
  }

  private async sendUpiPayouts(epochId: number, payouts: OffChainPayout[]) {
    const rzpKey    = process.env.RAZORPAY_KEY_ID!;
    const rzpSecret = process.env.RAZORPAY_KEY_SECRET!;
    const fxRate    = await this.getLiveUsdToInrRate();

    for (const p of payouts) {
      const amountUsd = p.usdc / 1_000_000;
      const amountInr = Math.floor(amountUsd * fxRate); // Live FX rate conversion

      if (amountInr < 100) { // < ₹1 minimum
        logger.warn('upi_below_minimum', { nodeId: p.nodeId, amountInr });
        continue;
      }

      try {
        const res = await axios.post(
          'https://api.razorpay.com/v1/payouts',
          {
            account_number: process.env.RAZORPAY_ACCOUNT_NUMBER,
            fund_account: {
              account_type: 'vpa',
              vpa: { address: p.dest },
              contact: {
                name:  `NodeAura User ${p.nodeId.slice(-6)}`,
                email: 'payouts@nodeaura.io',
                type:  'vendor',
              },
            },
            amount:    amountInr,
            currency:  'INR',
            mode:      'UPI',
            purpose:   'payout',
            queue_if_low_balance: true,
            narration: `NodeAura Epoch #${epochId}`,
            reference_id: `${epochId}_${p.nodeId}`,
          },
          { auth: { username: rzpKey, password: rzpSecret } }
        );

        const ref = res.data.id;
        logger.info('upi_sent', { nodeId: p.nodeId, ref, amountInr });
        await this.db.recordNodePayout(epochId, p.nodeId, p.usdc, 'upi', ref);
      } catch (err: any) {
        logger.error('upi_failed', { nodeId: p.nodeId, err: err.response?.data || err.message });
      }
    }
  }

  // ─── Runa.io — Gift Cards (Amazon / Flipkart) ─────────────────────────────

  private async sendGiftCards(epochId: number, payouts: OffChainPayout[]) {
    const runaKey = process.env.RUNA_API_KEY!;

    for (const p of payouts) {
      const amountUsd = parseFloat((p.usdc / 1_000_000).toFixed(2));
      if (amountUsd < 1) {
        logger.warn('giftcard_below_minimum', { nodeId: p.nodeId, amountUsd });
        continue;
      }

      try {
        // Runa.io order API — creates and emails voucher automatically
        const res = await axios.post(
          'https://api.runa.io/v1/orders',
          {
            currency:   'USD',
            amount:     amountUsd,
            product_id: process.env.RUNA_FLIPKART_PRODUCT_ID ?? process.env.RUNA_AMAZON_PRODUCT_ID,
            recipient: {
              email: p.dest,
              name:  `NodeAura User`,
            },
            metadata: {
              epoch_id: epochId,
              node_id:  p.nodeId,
            },
          },
          { headers: { 'X-Api-Key': runaKey, 'Content-Type': 'application/json' } }
        );

        const orderId = res.data.id;
        logger.info('giftcard_sent', { nodeId: p.nodeId, orderId, amountUsd });
        await this.db.recordNodePayout(epochId, p.nodeId, p.usdc, 'giftcard', orderId);
      } catch (err: any) {
        logger.error('giftcard_failed', { nodeId: p.nodeId, err: err.response?.data || err.message });
      }
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private groupByMethod(payouts: OffChainPayout[]) {
    return {
      paypal:   payouts.filter(p => p.method === 'paypal'),
      upi:      payouts.filter(p => p.method === 'upi'),
      giftcard: payouts.filter(p => p.method === 'giftcard'),
    };
  }
}
