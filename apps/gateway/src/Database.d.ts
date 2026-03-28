import { Pool } from 'pg';
export declare class Database {
    pool: Pool;
    constructor();
    migrate(): Promise<void>;
    getNode(nodeId: string): Promise<any>;
    createNode(data: any): Promise<any>;
    updatePayoutSettings(nodeId: string, method: string, destination: string): Promise<void>;
    recordNodePayout(epochId: number, nodeId: string, usdcAmount: number, method: string, ref: string | null): Promise<void>;
    getNodeEarnings(nodeId: string): Promise<any>;
    updateTrustScore(nodeId: string, score: number): Promise<void>;
    flagNode(nodeId: string, reason: string): Promise<void>;
    startSession(sessionId: string, nodeId: string): Promise<void>;
    endSession(sessionId: string, bytesTransferred: number): Promise<void>;
    recordProxyRequest(data: any): Promise<void>;
    billCustomer(customerId: string, costUsd: number, bytes: number): Promise<void>;
    getNetworkStats(): Promise<any>;
    getCustomerByApiKey(apiKey: string): Promise<any>;
    getCustomer(customerId: string): Promise<any>;
    getCustomerUsage(customerId: string): Promise<any>;
    getEpochSessions(epochId: number): Promise<any[]>;
    getEpochRevenue(epochId: number): Promise<number>;
    getCurrentEpochId(): Promise<number>;
    finalizeEpoch(epochId: number, totalUsdc: string, totalRevenueUsd: number): Promise<void>;
    createLabelingTask(data: any): Promise<any>;
    getOpenLabelingTasks(limit?: number): Promise<any[]>;
    submitTaskResponse(taskId: string, nodeId: string, answer: string, earningsUsdc: number): Promise<void>;
    getTaskResults(taskId: string): Promise<any[]>;
}
//# sourceMappingURL=Database.d.ts.map