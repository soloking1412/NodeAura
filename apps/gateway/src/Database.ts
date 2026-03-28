import { Pool } from 'pg';

export class Database {
  pool: Pool;  // public for admin routes

  constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  async migrate() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS nodes (
        node_id       TEXT PRIMARY KEY,
        wallet_address TEXT NOT NULL,
        peaq_did      TEXT,
        external_ip   TEXT NOT NULL,
        isp           TEXT,
        country       CHAR(2),
        city          TEXT,
        region        TEXT,
        trust_score        INTEGER DEFAULT 50,
        is_active          BOOLEAN DEFAULT true,
        is_slashed         BOOLEAN DEFAULT false,
        registered_at      TIMESTAMPTZ DEFAULT NOW(),
        total_bytes        BIGINT DEFAULT 0,
        total_usdc_earned  TEXT DEFAULT '0',
        payout_method      TEXT DEFAULT 'usdc',
        payout_destination TEXT DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS node_sessions (
        session_id      TEXT PRIMARY KEY,
        node_id         TEXT REFERENCES nodes(node_id),
        started_at      TIMESTAMPTZ DEFAULT NOW(),
        ended_at        TIMESTAMPTZ,
        bytes_transferred BIGINT DEFAULT 0,
        request_count   INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS customers (
        customer_id       TEXT PRIMARY KEY,
        name              TEXT NOT NULL,
        email             TEXT UNIQUE NOT NULL,
        api_key_hash      TEXT NOT NULL,
        plan              TEXT DEFAULT 'starter',
        balance_usd       NUMERIC(12,6) DEFAULT 0,
        monthly_gb_used   NUMERIC(12,6) DEFAULT 0,
        stripe_customer_id TEXT,
        is_active         BOOLEAN DEFAULT true,
        created_at        TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS proxy_requests (
        request_id        TEXT PRIMARY KEY,
        customer_id       TEXT REFERENCES customers(customer_id),
        node_id           TEXT REFERENCES nodes(node_id),
        target_url        TEXT,
        method            TEXT,
        response_status   INTEGER,
        bytes_transferred BIGINT,
        latency_ms        INTEGER,
        success           BOOLEAN,
        error_reason      TEXT,
        timestamp         TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS reward_epochs (
        epoch_id              SERIAL PRIMARY KEY,
        started_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ended_at              TIMESTAMPTZ,
        total_bytes           BIGINT DEFAULT 0,
        total_usdc_distributed TEXT DEFAULT '0',
        total_revenue_usd     NUMERIC(12,6) DEFAULT 0,
        node_count            INTEGER DEFAULT 0,
        tx_hash               TEXT,
        status                TEXT DEFAULT 'pending'
      );

      CREATE TABLE IF NOT EXISTS node_rewards (
        id              SERIAL PRIMARY KEY,
        epoch_id        INTEGER REFERENCES reward_epochs(epoch_id),
        node_id         TEXT REFERENCES nodes(node_id),
        wallet_address  TEXT NOT NULL,
        bytes_contributed BIGINT,
        share_percent   NUMERIC(8,6),
        usdc_earned     TEXT,
        usd_value       NUMERIC(12,6),
        payout_method   TEXT DEFAULT 'usdc',
        payout_ref      TEXT,
        claimed_at      TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS labeling_tasks (
        task_id         TEXT PRIMARY KEY,
        customer_id     TEXT REFERENCES customers(customer_id),
        task_type       TEXT NOT NULL,
        payload         JSONB NOT NULL,
        price_usdc      INTEGER NOT NULL,
        payout_usdc     INTEGER NOT NULL,
        status          TEXT DEFAULT 'open',
        created_at      TIMESTAMPTZ DEFAULT NOW(),
        expires_at      TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS task_responses (
        id              SERIAL PRIMARY KEY,
        task_id         TEXT REFERENCES labeling_tasks(task_id),
        node_id         TEXT REFERENCES nodes(node_id),
        answer          TEXT NOT NULL,
        earnings_usdc   INTEGER NOT NULL,
        answered_at     TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS referrals (
        referrer_node_id  TEXT REFERENCES nodes(node_id),
        referred_node_id  TEXT REFERENCES nodes(node_id),
        bonus_usdc_earned TEXT DEFAULT '0',
        created_at        TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (referrer_node_id, referred_node_id)
      );

      CREATE INDEX IF NOT EXISTS idx_proxy_requests_customer ON proxy_requests(customer_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_proxy_requests_node ON proxy_requests(node_id, timestamp);
      CREATE INDEX IF NOT EXISTS idx_node_rewards_epoch ON node_rewards(epoch_id);
      CREATE INDEX IF NOT EXISTS idx_nodes_active ON nodes(is_active, trust_score);
    `);

    // Ensure at least one epoch exists
    await this.pool.query(`
      INSERT INTO reward_epochs (started_at, status)
      SELECT NOW(), 'pending'
      WHERE NOT EXISTS (SELECT 1 FROM reward_epochs)
    `);
  }

  async getNode(nodeId: string) {
    const r = await this.pool.query('SELECT * FROM nodes WHERE node_id = $1', [nodeId]);
    return r.rows[0] || null;
  }

  async createNode(data: any) {
    const r = await this.pool.query(`
      INSERT INTO nodes
        (node_id, wallet_address, external_ip, isp, country, city, region,
         payout_method, payout_destination, registered_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
      ON CONFLICT (node_id) DO UPDATE
        SET external_ip=EXCLUDED.external_ip,
            payout_method=EXCLUDED.payout_method,
            payout_destination=EXCLUDED.payout_destination
      RETURNING *`,
      [data.nodeId, data.walletAddress, data.externalIp, data.isp,
       data.country, data.city, data.region,
       data.payoutMethod ?? 'usdc', data.payoutDestination ?? data.walletAddress]
    );
    return r.rows[0];
  }

  async updatePayoutSettings(nodeId: string, method: string, destination: string) {
    await this.pool.query(
      'UPDATE nodes SET payout_method=$1, payout_destination=$2 WHERE node_id=$3',
      [method, destination, nodeId]
    );
  }

  async recordNodePayout(epochId: number, nodeId: string, usdcAmount: number, method: string, ref: string | null) {
    const node = await this.getNode(nodeId);
    if (!node) return;
    await this.pool.query(`
      INSERT INTO node_rewards (epoch_id, node_id, wallet_address, usdc_earned, payout_method, payout_ref)
      VALUES ($1,$2,$3,$4,$5,$6)`,
      [epochId, nodeId, node.wallet_address, usdcAmount.toString(), method, ref]
    );
    await this.pool.query(
      `UPDATE nodes SET total_usdc_earned = (total_usdc_earned::bigint + $1)::text WHERE node_id=$2`,
      [usdcAmount, nodeId]
    );
  }

  async getNodeEarnings(nodeId: string) {
    const r = await this.pool.query(`
      SELECT
        COALESCE(SUM(usdc_earned::bigint), 0)       AS total_usdc,
        COALESCE(SUM(CASE WHEN status='pending'
          THEN usdc_earned::bigint ELSE 0 END), 0)  AS pending_usdc,
        COUNT(*)                                     AS epoch_count
      FROM node_rewards WHERE node_id=$1`, [nodeId]);
    return r.rows[0];
  }

  async getNodeTodayEarnings(nodeId: string) {
    const r = await this.pool.query(`
      SELECT COALESCE(SUM(bytes_transferred)::bigint, 0) AS bytes_today
      FROM node_sessions
      WHERE node_id=$1
        AND started_at >= NOW()::date
        AND ended_at IS NOT NULL`, [nodeId]);
    // Approximate: 1 GB = $4 revenue → 60% to nodes = $2.40/GB
    const bytesToday = Number(r.rows[0]?.bytes_today ?? 0);
    const usdcToday = Math.floor((bytesToday / 1e9) * 2.40 * 1e6); // in 6-decimal USDC
    return { today_usdc: usdcToday.toString() };
  }

  async updateTrustScore(nodeId: string, score: number) {
    await this.pool.query('UPDATE nodes SET trust_score=$1 WHERE node_id=$2', [score, nodeId]);
  }

  async flagNode(nodeId: string, reason: string) {
    await this.pool.query(
      'UPDATE nodes SET trust_score=GREATEST(0,trust_score-50), is_slashed=true WHERE node_id=$1',
      [nodeId]
    );
  }

  async startSession(sessionId: string, nodeId: string) {
    await this.pool.query(
      'INSERT INTO node_sessions(session_id, node_id) VALUES($1,$2)',
      [sessionId, nodeId]
    );
  }

  async endSession(sessionId: string, bytesTransferred: number) {
    await this.pool.query(
      'UPDATE node_sessions SET ended_at=NOW(), bytes_transferred=$1 WHERE session_id=$2',
      [bytesTransferred, sessionId]
    );
  }

  async recordProxyRequest(data: any) {
    await this.pool.query(`
      INSERT INTO proxy_requests
      (request_id,customer_id,node_id,target_url,method,response_status,
       bytes_transferred,latency_ms,success,error_reason)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [data.requestId, data.customerId, data.nodeId, data.targetUrl,
       data.method, data.responseStatus, data.bytesTransferred,
       data.latencyMs, data.success, data.errorReason]
    );
  }

  async billCustomer(customerId: string, costUsd: number, bytes: number) {
    await this.pool.query(`
      UPDATE customers
      SET balance_usd = balance_usd - $1,
          monthly_gb_used = monthly_gb_used + $2
      WHERE customer_id = $3`,
      [costUsd, bytes / (1024 ** 3), customerId]
    );
  }

  async getNetworkStats() {
    const r = await this.pool.query(`
      SELECT
        COUNT(DISTINCT n.node_id) as total_nodes,
        COUNT(DISTINCT n.country) as countries,
        COALESCE(SUM(ns.bytes_transferred),0) as total_bytes_today,
        COUNT(DISTINCT pr.customer_id) as active_customers
      FROM nodes n
      LEFT JOIN node_sessions ns ON n.node_id=ns.node_id
        AND ns.started_at > NOW() - INTERVAL '24 hours'
      LEFT JOIN proxy_requests pr ON pr.timestamp > NOW() - INTERVAL '24 hours'
      WHERE n.is_active=true
    `);
    return r.rows[0];
  }

  async getCustomerByApiKey(apiKey: string) {
    const r = await this.pool.query('SELECT * FROM customers WHERE is_active=true');
    const bcrypt = require('bcrypt');
    for (const customer of r.rows) {
      if (await bcrypt.compare(apiKey, customer.api_key_hash)) return customer;
    }
    return null;
  }

  async getCustomer(customerId: string) {
    const r = await this.pool.query('SELECT * FROM customers WHERE customer_id=$1', [customerId]);
    return r.rows[0];
  }

  async getCustomerUsage(customerId: string) {
    const r = await this.pool.query(`
      SELECT
        COUNT(*) as total_requests,
        COALESCE(SUM(bytes_transferred),0) as total_bytes,
        COALESCE(AVG(latency_ms),0) as avg_latency_ms,
        CASE WHEN COUNT(*)>0 THEN SUM(CASE WHEN success THEN 1 ELSE 0 END)::float / COUNT(*) ELSE 0 END as success_rate,
        COALESCE(SUM(bytes_transferred),0)::float / (1024*1024*1024) as total_gb
      FROM proxy_requests
      WHERE customer_id=$1 AND timestamp > NOW() - INTERVAL '30 days'`,
      [customerId]
    );
    return r.rows[0];
  }

  async getEpochSessions(epochId: number) {
    const epoch = await this.pool.query(
      'SELECT * FROM reward_epochs WHERE epoch_id=$1', [epochId]
    );
    if (!epoch.rows[0]) return [];
    const { started_at, ended_at } = epoch.rows[0];
    const r = await this.pool.query(`
      SELECT ns.node_id, SUM(ns.bytes_transferred) as bytes_transferred
      FROM node_sessions ns
      WHERE ns.started_at >= $1
        AND (ns.ended_at <= COALESCE($2, NOW()) OR $2 IS NULL)
      GROUP BY ns.node_id HAVING SUM(ns.bytes_transferred) > 0`,
      [started_at, ended_at]
    );
    return r.rows;
  }

  async getEpochRevenue(epochId: number) {
    const epoch = await this.pool.query(
      'SELECT * FROM reward_epochs WHERE epoch_id=$1', [epochId]
    );
    if (!epoch.rows[0]) return 0;
    const { started_at, ended_at } = epoch.rows[0];
    const r = await this.pool.query(`
      SELECT COALESCE(SUM(bytes_transferred),0) as total_bytes
      FROM proxy_requests
      WHERE timestamp >= $1 AND timestamp <= COALESCE($2, NOW())`,
      [started_at, ended_at]
    );
    const totalGb = (r.rows[0].total_bytes || 0) / (1024 ** 3);
    return totalGb * 3.5;
  }

  async getCurrentEpochId(): Promise<number> {
    const r = await this.pool.query(
      "SELECT epoch_id FROM reward_epochs WHERE status='pending' ORDER BY epoch_id DESC LIMIT 1"
    );
    return r.rows[0]?.epoch_id || 1;
  }

  async finalizeEpoch(epochId: number, totalUsdc: string, totalRevenueUsd: number) {
    await this.pool.query(`
      UPDATE reward_epochs
      SET ended_at=NOW(), total_usdc_distributed=$1, total_revenue_usd=$2, status='distributed'
      WHERE epoch_id=$3`,
      [totalUsdc, totalRevenueUsd, epochId]
    );
    await this.pool.query("INSERT INTO reward_epochs (started_at, status) VALUES (NOW(), 'pending')");
  }

  // ─── Labeling Tasks ─────────────────────────────────────────────────────────

  async createLabelingTask(data: any) {
    const r = await this.pool.query(`
      INSERT INTO labeling_tasks
        (task_id, customer_id, task_type, payload, price_usdc, payout_usdc, expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [data.taskId, data.customerId, data.type, JSON.stringify(data.payload),
       data.priceUsdc, data.payoutUsdc, data.expiresAt]
    );
    return r.rows[0];
  }

  async getOpenLabelingTasks(limit = 10): Promise<any[]> {
    const r = await this.pool.query(`
      SELECT * FROM labeling_tasks
      WHERE status='open' AND expires_at > NOW()
      ORDER BY created_at ASC LIMIT $1`, [limit]
    );
    return r.rows;
  }

  async submitTaskResponse(taskId: string, nodeId: string, answer: string, earningsUsdc: number) {
    await this.pool.query(
      `INSERT INTO task_responses (task_id, node_id, answer, earnings_usdc) VALUES ($1,$2,$3,$4)`,
      [taskId, nodeId, answer, earningsUsdc]
    );
    // Mark completed if enough responses (consensus: 3)
    const count = await this.pool.query(
      'SELECT COUNT(*) FROM task_responses WHERE task_id=$1', [taskId]
    );
    if (parseInt(count.rows[0].count) >= 3) {
      await this.pool.query(`UPDATE labeling_tasks SET status='completed' WHERE task_id=$1`, [taskId]);
    }
    // Accumulate pending payout for node
    await this.pool.query(
      `UPDATE nodes SET total_usdc_earned=(total_usdc_earned::bigint + $1)::text WHERE node_id=$2`,
      [earningsUsdc, nodeId]
    );
  }

  async getTaskResults(taskId: string) {
    const r = await this.pool.query(
      `SELECT answer, COUNT(*) as votes FROM task_responses WHERE task_id=$1 GROUP BY answer ORDER BY votes DESC`,
      [taskId]
    );
    return r.rows;
  }
}
