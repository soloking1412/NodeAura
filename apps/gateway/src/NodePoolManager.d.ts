import { Socket } from 'socket.io';
import { PhoneNode } from '@nodeaura/shared';
import { Database } from './Database';
import { IpVerifier } from './IpVerifier';
export declare class NodePoolManager {
    private db;
    private ipVerifier;
    private nodes;
    private nodeIdToSocket;
    constructor(db: Database, ipVerifier: IpVerifier);
    registerNode(socket: Socket, msg: any): Promise<{
        nodeId: string;
    }>;
    selectNode(countryFilter?: string): PhoneNode | null;
    getSocketForNode(nodeId: string): string | undefined;
    getNodeBySocket(socketId: string): PhoneNode | undefined;
    handleHeartbeat(socketId: string, msg: any): Promise<void>;
    pauseNode(socketId: string, reason: string): Promise<void>;
    resumeNode(socketId: string): Promise<void>;
    removeNode(socketId: string): Promise<void>;
    recordSuccessfulRequest(nodeId: string, bytes: number): Promise<void>;
    flagFraud(nodeId: string, reason: string): Promise<void>;
    getActiveNodeCount(): number;
    private cleanStaleNodes;
    private scheduleDailyReset;
}
//# sourceMappingURL=NodePoolManager.d.ts.map