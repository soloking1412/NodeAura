import { Server as SocketIOServer } from 'socket.io';
import { NodePoolManager } from './NodePoolManager';
import { Database } from './Database';
import { v4 as uuid } from 'uuid';

interface PendingRequest {
  resolve: (data: any) => void;
  reject: (err: Error) => void;
  nodeId: string;
  startTime: number;
  targetUrl: string;
  customerId: string;
  bytes: number;
  timeout: ReturnType<typeof setTimeout>;
}

export class ProxyRouter {
  private io!: SocketIOServer;
  private pendingRequests: Map<string, PendingRequest> = new Map();
  private readonly REQUEST_TIMEOUT_MS = 30_000;

  constructor(private nodePool: NodePoolManager, private db: Database) {}

  setIo(io: SocketIOServer) { this.io = io; }

  async route(params: {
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
  }> {
    const node = this.nodePool.selectNode(params.country);
    if (!node) {
      throw new Error('No available nodes. Try again in a moment.');
    }

    const requestId = uuid();
    const socketId = this.nodePool.getSocketForNode(node.nodeId)!;
    const startTime = Date.now();

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        this.nodePool.flagFraud(node.nodeId, 'timeout');
        reject(new Error('Request timed out'));
      }, this.REQUEST_TIMEOUT_MS);

      this.pendingRequests.set(requestId, {
        resolve, reject, nodeId: node.nodeId,
        startTime, targetUrl: params.targetUrl,
        customerId: params.customerId, bytes: 0, timeout
      });

      // Send request to phone node
      this.io.to(socketId).emit('PROXY_REQUEST', {
        type: 'PROXY_REQUEST',
        requestId,
        url: params.targetUrl,
        method: params.method,
        headers: params.headers,
        body: params.body,
      });
    });
  }

  async handleResponse(msg: {
    requestId: string;
    status: number;
    headers: Record<string, string>;
    body: string;
    bytesUsed: number;
  }) {
    const pending = this.pendingRequests.get(msg.requestId);
    if (!pending) return;

    clearTimeout(pending.timeout);
    this.pendingRequests.delete(msg.requestId);

    const latencyMs = Date.now() - pending.startTime;

    // Record in DB
    await this.db.recordProxyRequest({
      requestId: msg.requestId,
      customerId: pending.customerId,
      nodeId: pending.nodeId,
      targetUrl: pending.targetUrl,
      method: 'GET',
      responseStatus: msg.status,
      bytesTransferred: msg.bytesUsed,
      latencyMs,
      success: true,
      errorReason: null,
    });

    await this.nodePool.recordSuccessfulRequest(pending.nodeId, msg.bytesUsed);

    pending.resolve({
      status: msg.status,
      headers: msg.headers,
      body: msg.body,
      nodeId: pending.nodeId,
      latencyMs,
      bytesTransferred: msg.bytesUsed,
    });
  }

  async handleError(msg: { requestId: string; error: string }) {
    const pending = this.pendingRequests.get(msg.requestId);
    if (!pending) return;

    clearTimeout(pending.timeout);
    this.pendingRequests.delete(msg.requestId);

    await this.db.recordProxyRequest({
      requestId: msg.requestId,
      customerId: pending.customerId,
      nodeId: pending.nodeId,
      targetUrl: pending.targetUrl,
      method: 'GET',
      responseStatus: 0,
      bytesTransferred: 0,
      latencyMs: Date.now() - pending.startTime,
      success: false,
      errorReason: msg.error,
    });

    pending.reject(new Error(msg.error));
  }
}
