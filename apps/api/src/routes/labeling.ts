import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { v4 as uuid } from 'uuid';
import { Database } from '../../../gateway/src/Database';
import { LabelingQueue } from '../../../gateway/src/LabelingQueue';
import { logger } from '../../../gateway/src/Logger';
import { authenticate } from '../middleware/authenticate';
import { LABELING_PRICING_USD_PER_TASK, USDC_UNIT, type TaskType } from '@nodeaura/shared';

const router = Router();
const db     = new Database();
// LabelingQueue instance injected from main index.ts via module singleton
let labelingQueue: LabelingQueue;
export function setLabelingQueue(q: LabelingQueue) { labelingQueue = q; }

const batchSchema = z.object({
  type:     z.enum(['image_label', 'text_classify', 'sentiment', 'ocr_verify']),
  items:    z.array(z.object({
    imageUrl:  z.string().url().optional(),
    text:      z.string().max(2000).optional(),
    question:  z.string().min(1),
    options:   z.array(z.string()).min(2).max(8),
  })).min(1).max(1000),
  ttlHours: z.number().min(1).max(168).optional(),
});

// ─── POST /v1/labeling/batch — submit a labeling job ─────────────────────────

router.post('/batch', authenticate, async (req: Request, res: Response) => {
  const parsed = batchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
  }

  const { type, items, ttlHours } = parsed.data;
  const pricePerTask = LABELING_PRICING_USD_PER_TASK[type as TaskType];
  const totalCost    = pricePerTask * items.length;

  // Check balance
  const customer = await db.getCustomer(req.customer.customer_id);
  if (customer.balance_usd < totalCost) {
    return res.status(402).json({
      error:    'Insufficient balance',
      required: totalCost,
      balance:  customer.balance_usd,
    });
  }

  // Deduct cost upfront
  await db.pool.query(
    'UPDATE customers SET balance_usd=balance_usd-$1 WHERE customer_id=$2',
    [totalCost, req.customer.customer_id]
  );

  const taskIds = await labelingQueue.enqueueBatch({
    customerId: req.customer.customer_id,
    type:       type as TaskType,
    items,
    ttlHours,
  });

  // Set price on tasks
  const priceUsdc = Math.floor(pricePerTask * USDC_UNIT);
  await db.pool.query(
    `UPDATE labeling_tasks SET price_usdc=$1 WHERE task_id=ANY($2)`,
    [priceUsdc, taskIds]
  );

  logger.info('labeling_batch_created', {
    customerId: req.customer.customer_id,
    count:      taskIds.length,
    type,
    totalCost,
  });

  res.json({
    success:    true,
    batchId:    uuid(),
    taskCount:  taskIds.length,
    taskIds:    taskIds.slice(0, 10), // first 10 for reference
    costUsd:    totalCost,
    pricePerTask,
    estimatedHours: ttlHours ?? 24,
  });
});

// ─── GET /v1/labeling/results/:taskId ────────────────────────────────────────

router.get('/results/:taskId', authenticate, async (req: Request, res: Response) => {
  const results = await db.getTaskResults(req.params.taskId);
  if (!results.length) return res.status(404).json({ error: 'Task not found or no responses yet' });

  const consensus = results[0]; // highest-voted answer
  res.json({
    taskId:    req.params.taskId,
    consensus: consensus.answer,
    confidence: parseInt(consensus.votes) / results.reduce((s: number, r: any) => s + parseInt(r.votes), 0),
    breakdown: results,
  });
});

// ─── GET /v1/labeling/pricing ─────────────────────────────────────────────────

router.get('/pricing', (req: Request, res: Response) => {
  res.json({
    pricing:     LABELING_PRICING_USD_PER_TASK,
    minBatch:    1,
    maxBatch:    1000,
    turnaround:  '< 24 hours (typically 2–6 hours)',
    quality:     'Consensus of 3 independent responses per task',
  });
});

export default router;
