import { ethers } from 'ethers';
import { Database } from './Database';
import { REVENUE_SPLIT, TRUST_SCORE, USDC_UNIT } from '@nodeaura/shared';
import { PayoutManager } from './PayoutManager';
import { logger } from './Logger';

export class RewardCalculator {
  private provider: ethers.JsonRpcProvider;
  private contract: ethers.Contract | null = null;
  private payoutManager: PayoutManager;
  private isInitialized: boolean = false;

  constructor(private db: Database) {
    this.provider = new ethers.JsonRpcProvider(process.env.PEAQ_RPC_URL);
    this.payoutManager = new PayoutManager(db);

    try {
      // Validate private key format
      const privateKey = process.env.DEPLOYER_PRIVATE_KEY;
      if (!privateKey) {
        throw new Error('DEPLOYER_PRIVATE_KEY not set in environment');
      }

      // Check if it's a valid hex string (with or without 0x prefix)
      const hexKey = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
      if (!/^0x[0-9a-fA-F]{64}$/.test(hexKey)) {
        throw new Error(
          `DEPLOYER_PRIVATE_KEY must be a 64-character hex string (32 bytes). Got: ${privateKey.substring(0, 10)}...`
        );
      }

      const wallet = new ethers.Wallet(privateKey, this.provider);
      const contractAddress = process.env.PAYOUTS_CONTRACT_ADDRESS;

      if (!contractAddress || contractAddress === '0x_after_deploy') {
        logger.warn('reward_calc_init', {
          status: 'contract_not_deployed',
          msg: 'Deploy contracts and set PAYOUTS_CONTRACT_ADDRESS to enable on-chain payouts',
        });
      } else {
        this.contract = new ethers.Contract(contractAddress, PAYOUTS_ABI, wallet);
        this.isInitialized = true;
        logger.info('reward_calc_init', { status: 'ready', contract: contractAddress });
      }

      this.scheduleWeeklyDistribution();
    } catch (err: any) {
      logger.error('reward_calc_init_failed', { err: err.message });
      // Don't crash the gateway — log the error and continue
      // Payouts will fail until this is fixed
    }
  }

  async calculateAndDistribute(epochId: number) {
    if (!this.isInitialized) {
      logger.warn('epoch_skip', { epochId, reason: 'reward_calculator_not_initialized' });
      return;
    }

    logger.info('epoch_start', { epochId });

    const sessions        = await this.db.getEpochSessions(epochId);
    const totalBytes      = sessions.reduce((s: number, r: any) => s + Number(r.bytes_transferred), 0);
    const totalRevenueUsd = await this.db.getEpochRevenue(epochId);

    if (totalBytes === 0 || totalRevenueUsd === 0) {
      logger.info('epoch_skip', { epochId, reason: 'no activity' });
      await this.db.finalizeEpoch(epochId, '0', 0);
      return;
    }

    // Node pool = 60% of revenue → converted to USDC 6-decimal units
    const nodeRevenueUsd = totalRevenueUsd * REVENUE_SPLIT.nodeOperator;
    const totalUsdcPool  = Math.floor(nodeRevenueUsd * USDC_UNIT);

    logger.info('epoch_pool', { epochId, totalRevenueUsd, nodeRevenueUsd, totalUsdcPool });

    const onChainWallets:  string[] = [];
    const onChainAmounts:  bigint[] = [];
    const offChainPayouts: { nodeId: string; usdc: number; method: string; dest: string }[] = [];

    for (const session of sessions) {
      const node = await this.db.getNode(session.node_id);
      if (!node || node.is_slashed) continue;

      const share = Number(session.bytes_transferred) / totalBytes;
      let   usdc6 = Math.floor(totalUsdcPool * share);

      if (node.trust_score >= TRUST_SCORE.premiumThreshold) {
        usdc6 = Math.floor(usdc6 * TRUST_SCORE.multiplierPremium);
      }

      if (usdc6 === 0) continue;

      if (!node.payout_method || node.payout_method === 'usdc') {
        onChainWallets.push(node.wallet_address);
        onChainAmounts.push(BigInt(usdc6));
      } else {
        offChainPayouts.push({
          nodeId: node.node_id,
          usdc:   usdc6,
          method: node.payout_method,
          dest:   node.payout_destination ?? '',
        });
      }
    }

    // ── On-chain USDC (batches of 200) ────────────────────────────────────────
    if (this.contract && onChainWallets.length > 0) {
      const BATCH = 200;
      for (let i = 0; i < onChainWallets.length; i += BATCH) {
        const w = onChainWallets.slice(i, i + BATCH);
        const a = onChainAmounts.slice(i, i + BATCH);
        try {
          const tx  = await this.contract.allocateEpochPayouts(epochId, w, a);
          const rec = await tx.wait();
          logger.info('on_chain_batch', { epochId, batch: Math.floor(i / BATCH) + 1, count: w.length, txHash: rec.hash });
        } catch (err: any) {
          logger.error('on_chain_batch_failed', { epochId, err: err.message });
        }
      }
    } else if (onChainWallets.length > 0) {
      logger.warn('on_chain_skip', { epochId, count: onChainWallets.length, reason: 'contract_not_initialized' });
    }

    // ── Off-chain payouts (PayPal / UPI / Gift Cards) ─────────────────────────
    if (offChainPayouts.length > 0) {
      await this.payoutManager.processOffChainPayouts(epochId, offChainPayouts);
    }

    const totalUsdc6 =
      onChainAmounts.reduce((s, v) => s + v, 0n) +
      BigInt(offChainPayouts.reduce((s, p) => s + p.usdc, 0));

    await this.db.finalizeEpoch(epochId, totalUsdc6.toString(), totalRevenueUsd);
    logger.info('epoch_done', {
      epochId,
      onChainNodes:  onChainWallets.length,
      offChainNodes: offChainPayouts.length,
      totalUsdc6:    totalUsdc6.toString(),
    });
  }

  private scheduleWeeklyDistribution() {
    const now   = new Date();
    const next  = new Date(now);
    next.setUTCDate(now.getUTCDate() + (7 - now.getUTCDay()));
    next.setUTCHours(0, 0, 0, 0);
    const ms    = next.getTime() - now.getTime();

    logger.info('epoch_scheduled', { nextRun: next.toISOString() });

    setTimeout(async () => {
      const id = await this.db.getCurrentEpochId();
      await this.calculateAndDistribute(id);
      setInterval(async () => {
        const eid = await this.db.getCurrentEpochId();
        await this.calculateAndDistribute(eid);
      }, 7 * 24 * 60 * 60 * 1000);
    }, ms);
  }
}

const PAYOUTS_ABI = [
  'function allocateEpochPayouts(uint256 epochId, address[] calldata nodeWallets, uint256[] calldata amounts) external',
  'function currentEpochId() external view returns (uint256)',
  'function getContractBalance() external view returns (uint256)',
];
