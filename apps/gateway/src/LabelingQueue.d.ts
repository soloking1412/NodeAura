import { Server as SocketIOServer } from 'socket.io';
import { Database } from './Database';
import { type TaskType } from '@nodeaura/shared';
export declare class LabelingQueue {
    private db;
    private io;
    constructor(db: Database);
    setIo(io: SocketIOServer): void;
    /** Called by B2B API to enqueue a batch of tasks */
    enqueueBatch(params: {
        customerId: string;
        type: TaskType;
        items: {
            imageUrl?: string;
            text?: string;
            question: string;
            options: string[];
        }[];
        ttlHours?: number;
    }): Promise<string[]>;
    /** Dispatches tasks to idle nodes via WebSocket */
    dispatchPendingTasks(): Promise<void>;
    /** Called when a node submits a task response */
    handleResponse(nodeId: string, taskId: string, answer: string): Promise<number>;
}
//# sourceMappingURL=LabelingQueue.d.ts.map