"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LabelingQueue = void 0;
const Logger_1 = require("./Logger");
const uuid_1 = require("uuid");
const shared_1 = require("@nodeaura/shared");
class LabelingQueue {
    constructor(db) {
        this.db = db;
    }
    setIo(io) { this.io = io; }
    /** Called by B2B API to enqueue a batch of tasks */
    async enqueueBatch(params) {
        const taskIds = [];
        const expiresAt = new Date(Date.now() + (params.ttlHours ?? 24) * 3600000);
        const payoutPerTask = Math.floor(shared_1.LABELING_PAYOUT_USD_PER_TASK[params.type] * shared_1.USDC_UNIT);
        for (const item of params.items) {
            const taskId = (0, uuid_1.v4)();
            await this.db.createLabelingTask({
                taskId,
                customerId: params.customerId,
                type: params.type,
                payload: item,
                priceUsdc: 0, // set by billing middleware
                payoutUsdc: payoutPerTask,
                expiresAt,
            });
            taskIds.push(taskId);
        }
        Logger_1.logger.info('labeling_batch_enqueued', {
            customerId: params.customerId,
            type: params.type,
            count: taskIds.length,
        });
        // Dispatch open tasks to available connected nodes
        this.dispatchPendingTasks();
        return taskIds;
    }
    /** Dispatches tasks to idle nodes via WebSocket */
    async dispatchPendingTasks() {
        const tasks = await this.db.getOpenLabelingTasks(50);
        if (tasks.length === 0)
            return;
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
    async handleResponse(nodeId, taskId, answer) {
        const tasks = await this.db.getOpenLabelingTasks(1);
        const task = tasks.find(t => t.task_id === taskId);
        if (!task)
            return 0;
        const payoutUsdc = parseInt(task.payout_usdc ?? '0');
        await this.db.submitTaskResponse(taskId, nodeId, answer, payoutUsdc);
        Logger_1.logger.info('task_response', { nodeId, taskId, answer, payoutUsdc });
        return payoutUsdc;
    }
}
exports.LabelingQueue = LabelingQueue;
//# sourceMappingURL=LabelingQueue.js.map