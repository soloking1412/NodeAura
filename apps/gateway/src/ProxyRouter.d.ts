import { Server as SocketIOServer } from 'socket.io';
import { NodePoolManager } from './NodePoolManager';
import { Database } from './Database';
export declare class ProxyRouter {
    private nodePool;
    private db;
    private io;
    private pendingRequests;
    private readonly REQUEST_TIMEOUT_MS;
    constructor(nodePool: NodePoolManager, db: Database);
    setIo(io: SocketIOServer): void;
    route(params: {
        customerId: string;
        targetUrl: string;
        method: string;
        headers: Record<string, string>;
        body?: string;
        country?: string;
    }): Promise<{
        status: number;
        headers: Record<string, string>;
        body: string;
        nodeId: string;
        latencyMs: number;
        bytesTransferred: number;
    }>;
    handleResponse(msg: {
        requestId: string;
        status: number;
        headers: Record<string, string>;
        body: string;
        bytesUsed: number;
    }): Promise<void>;
    handleError(msg: {
        requestId: string;
        error: string;
    }): Promise<void>;
}
//# sourceMappingURL=ProxyRouter.d.ts.map