import { Server as SocketIOServer } from 'socket.io';
import { Database } from './Database';
import { logger } from './Logger';
import { v4 as uuid } from 'uuid';
import { LABELING_PAYOUT_USD_PER_TASK, USDC_UNIT, type TaskType } from '@nodeaura/shared';

export class LabelingQueue {
  private io!: SocketIOServer;

  constructor(private db: Database) {}

  setIo(io: SocketIOServer) { this.io = io; }

  /** Called by B2B API to enqueue a batch of tasks */
  async enqueueBatch(params: {
    customerId: string;
    type: TaskType;
    items: { imageUrl?: string; text?: string; question: string; options: string[] }[];
    ttlHours?: number;
  }): Promise<string[]> {
    const taskIds: string[] = [];
    const expiresAt = new Date(Date.now() + (params.ttlHours ?? 24) * 3_600_000);
    const payoutPerTask = Math.floor(LABELING_PAYOUT_USD_PER_TASK[params.type] * USDC_UNIT);

    for (const item of params.items) {
      const taskId = uuid();
      await this.db.createLabelingTask({
        taskId,
        customerId: params.customerId,
        type:       params.type,
        payload:    item,
        priceUsdc:  0,  // set by billing middleware
        payoutUsdc: payoutPerTask,
        expiresAt,
      });
      taskIds.push(taskId);
    }

    logger.info('labeling_batch_enqueued', {
      customerId: params.customerId,
      type:       params.type,
      count:      taskIds.length,
    });

    // Dispatch open tasks to available connected nodes
    this.dispatchPendingTasks();
    return taskIds;
  }

  /** Dispatches tasks to idle nodes via WebSocket */
  async dispatchPendingTasks() {
    const tasks = await this.db.getOpenLabelingTasks(50);
    if (tasks.length === 0) return;

    const sockets = Array.from(this.io.sockets.sockets.values());
    for (const task of tasks) {
      // Pick a random available socket to send the task
      const socket = sockets[Math.floor(Math.random() * sockets.length)];
      if (socket) {
        socket.emit('LABELING_TASK', { task });
      }
    }
  }

  /** Called when a node submits a task response */
  async handleResponse(nodeId: string, taskId: string, answer: string): Promise<number> {
    const tasks = await this.db.getOpenLabelingTasks(1);
    const task  = tasks.find(t => t.task_id === taskId);
    if (!task) return 0;

    const payoutUsdc = parseInt(task.payout_usdc ?? '0');
    await this.db.submitTaskResponse(taskId, nodeId, answer, payoutUsdc);

    logger.info('task_response', { nodeId, taskId, answer, payoutUsdc });
    return payoutUsdc;
  }
}
