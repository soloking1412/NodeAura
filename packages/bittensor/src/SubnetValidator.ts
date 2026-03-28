/**
 * NodeAura Bittensor Subnet — Validator
 *
 * Role: Validators score Miners (phone nodes) based on:
 *   1. Uptime (heartbeat regularity)
 *   2. Residential verification score (from peaq DID + IPQS)
 *   3. Proxy request success rate
 *   4. Data labeling accuracy (consensus match rate)
 *
 * Scoring feeds into Bittensor YuMa consensus — higher score = more TAO emissions.
 *
 * IMPORTANT: Bittensor SDK is Python-only. This TypeScript scaffold generates
 * the JSON config consumed by the Python validator process (apps/validator/validator.py).
 * Run the Python process alongside the Node.js gateway.
 *
 * Setup:
 *   pip install bittensor
 *   btcli wallet new_coldkey --wallet.name nodeaura_validator
 *   btcli subnet register --netuid <YOUR_NETUID> --wallet.name nodeaura_validator
 */

// NOTE: Bittensor is a Plan B feature (optional). Database and Logger imports
// are handled by the Python validator process (apps/validator/validator.py).
// This TypeScript scaffold generates JSON config only.

// import { Database } from '../../apps/gateway/src/Database';
// import { logger } from '../../apps/gateway/src/Logger';
import * as fs from 'fs';
import * as path from 'path';

// Simple logger for local use
const logger = {
  info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
  warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
  error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || ''),
};

// Mock Database type for TypeScript compilation (actual DB is in Python validator)
type Database = any;

export interface MinerScore {
  hotkey:             string;   // Bittensor hotkey = EVM wallet address
  uptimeScore:        number;   // 0–1
  residentialScore:   number;   // 0–1
  successRateScore:   number;   // 0–1
  labelAccuracyScore: number;   // 0–1
  finalScore:         number;   // weighted average
}

// Weights for each dimension (must sum to 1.0)
const WEIGHTS = {
  uptime:      0.30,
  residential: 0.25,
  success:     0.30,
  accuracy:    0.15,
};

export class SubnetValidator {
  constructor(private db: Database) {}

  async scoreMiner(nodeId: string): Promise<MinerScore> {
    const node = await this.db.getNode(nodeId);
    if (!node) throw new Error(`Node ${nodeId} not found`);

    // Residential score from trust_score (0–100 → 0–1)
    const residentialScore = Math.min(node.trust_score / 100, 1);

    // Uptime: heartbeat regularity (approximated from session data)
    const uptimeScore = await this.calcUptimeScore(nodeId);

    // Request success rate from proxy_requests
    const successRateScore = await this.calcSuccessRate(nodeId);

    // Labeling accuracy from task_responses consensus
    const labelAccuracyScore = await this.calcLabelAccuracy(nodeId);

    const finalScore =
      uptimeScore        * WEIGHTS.uptime +
      residentialScore   * WEIGHTS.residential +
      successRateScore   * WEIGHTS.success +
      labelAccuracyScore * WEIGHTS.accuracy;

    return {
      hotkey:             node.wallet_address,
      uptimeScore,
      residentialScore,
      successRateScore,
      labelAccuracyScore,
      finalScore,
    };
  }

  async buildWeightsVector(): Promise<{ hotkeys: string[]; scores: number[] }> {
    const nodes = await this.db.pool.query(
      "SELECT node_id FROM nodes WHERE is_active=true AND is_slashed=false"
    );

    const hotkeys: string[] = [];
    const scores:  number[] = [];

    for (const row of nodes.rows) {
      try {
        const score = await this.scoreMiner(row.node_id);
        hotkeys.push(score.hotkey);
        scores.push(score.finalScore);
      } catch (err: any) {
        logger.warn('validator_score_failed', { nodeId: row.node_id, err: err.message });
      }
    }

    // Normalize scores to 0–65535 (uint16 range for Bittensor weights)
    const max = Math.max(...scores, 1);
    const normalized = scores.map(s => Math.round((s / max) * 65535));

    // Write to JSON file consumed by Python validator process
    const out = { hotkeys, weights: normalized, timestamp: Date.now() };
    fs.writeFileSync(
      path.join(process.cwd(), 'validator_weights.json'),
      JSON.stringify(out, null, 2)
    );

    logger.info('weights_built', { count: hotkeys.length });
    return { hotkeys, scores: normalized };
  }

  private async calcUptimeScore(nodeId: string): Promise<number> {
    const r = await this.db.pool.query(`
      SELECT
        SUM(EXTRACT(EPOCH FROM COALESCE(ended_at, NOW()) - started_at)) as online_secs,
        EXTRACT(EPOCH FROM (NOW() - MIN(started_at)))                    as total_secs
      FROM node_sessions
      WHERE node_id=$1 AND started_at > NOW() - INTERVAL '7 days'`,
      [nodeId]
    );
    const { online_secs, total_secs } = r.rows[0];
    if (!total_secs || total_secs === 0) return 0;
    return Math.min(parseFloat(online_secs) / parseFloat(total_secs), 1);
  }

  private async calcSuccessRate(nodeId: string): Promise<number> {
    const r = await this.db.pool.query(`
      SELECT
        COUNT(*)                                       AS total,
        SUM(CASE WHEN success THEN 1 ELSE 0 END)::float AS success_count
      FROM proxy_requests
      WHERE node_id=$1 AND timestamp > NOW() - INTERVAL '7 days'`,
      [nodeId]
    );
    const { total, success_count } = r.rows[0];
    if (!total || parseInt(total) === 0) return 0.5; // neutral if no data
    return parseFloat(success_count) / parseInt(total);
  }

  private async calcLabelAccuracy(nodeId: string): Promise<number> {
    const r = await this.db.pool.query(`
      WITH node_answers AS (
        SELECT tr.task_id, tr.answer
        FROM task_responses tr
        WHERE tr.node_id=$1
      ),
      consensus AS (
        SELECT task_id, answer AS top_answer
        FROM (
          SELECT task_id, answer, COUNT(*) as cnt,
                 ROW_NUMBER() OVER (PARTITION BY task_id ORDER BY COUNT(*) DESC) AS rn
          FROM task_responses GROUP BY task_id, answer
        ) ranked WHERE rn = 1
      )
      SELECT
        COUNT(*)                                                            AS total,
        SUM(CASE WHEN na.answer = c.top_answer THEN 1 ELSE 0 END)::float  AS matches
      FROM node_answers na
      JOIN consensus c ON c.task_id = na.task_id`,
      [nodeId]
    );
    const { total, matches } = r.rows[0];
    if (!total || parseInt(total) === 0) return 0.5;
    return parseFloat(matches) / parseInt(total);
  }
}
