"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NodePoolManager = void 0;
const shared_1 = require("@nodeaura/shared");
const uuid_1 = require("uuid");
class NodePoolManager {
    constructor(db, ipVerifier) {
        this.db = db;
        this.ipVerifier = ipVerifier;
        // In-memory node pool for fast routing
        this.nodes = new Map(); // socketId → PhoneNode
        this.nodeIdToSocket = new Map(); // nodeId → socketId
        // Reset stale nodes on startup
        setInterval(() => this.cleanStaleNodes(), 30000);
        // Reset daily byte counters at midnight UTC
        this.scheduleDailyReset();
    }
    async registerNode(socket, msg) {
        const ip = socket.handshake.headers['x-forwarded-for']
            || socket.handshake.address;
        // Verify residential IP
        const ipInfo = await this.ipVerifier.verify(ip);
        if (!ipInfo.isResidential) {
            throw new Error('Non-residential IP detected. VPN/datacenter IPs not allowed.');
        }
        // Check for duplicate IPs (same IP, different node IDs = fraud)
        const existingNode = [...this.nodes.values()].find(n => n.externalIp === ip);
        if (existingNode && existingNode.nodeId !== msg.nodeId) {
            await this.flagFraud(existingNode.nodeId, 'duplicate_ip');
            throw new Error('IP already registered to another node');
        }
        // Load or create node record in DB
        let dbNode = await this.db.getNode(msg.nodeId);
        if (!dbNode) {
            dbNode = await this.db.createNode({
                nodeId: msg.nodeId,
                walletAddress: msg.walletAddress,
                externalIp: ip,
                isp: ipInfo.isp,
                country: ipInfo.country,
                city: ipInfo.city,
                region: ipInfo.region,
                trustScore: shared_1.TRUST_SCORE.initial,
                registeredAt: new Date(),
            });
        }
        // If trust score too low, reject
        if (dbNode.trust_score < shared_1.TRUST_SCORE.minimumToRoute) {
            throw new Error('Trust score too low. Contact support.');
        }
        const sessionId = (0, uuid_1.v4)();
        const node = {
            nodeId: msg.nodeId,
            walletAddress: msg.walletAddress,
            socketId: socket.id,
            externalIp: ip,
            isp: dbNode.isp || ipInfo.isp,
            country: dbNode.country || ipInfo.country,
            city: dbNode.city || ipInfo.city,
            region: dbNode.region || ipInfo.region,
            isResidential: true,
            bytesUsedToday: 0,
            dailyCapBytes: msg.dailyCapBytes || 500 * 1024 * 1024, // 500MB default
            trustScore: dbNode.trust_score || shared_1.TRUST_SCORE.initial,
            isAvailable: true,
            wifiOnly: msg.wifiOnly ?? true,
            lastHeartbeat: new Date(),
            registeredAt: new Date(dbNode.registered_at),
            sessionId,
            payoutMethod: dbNode.payout_method || 'usdc',
            payoutDestination: dbNode.payout_destination || '',
        };
        this.nodes.set(socket.id, node);
        this.nodeIdToSocket.set(msg.nodeId, socket.id);
        // Record session start
        await this.db.startSession(sessionId, msg.nodeId);
        console.log(`Node registered: ${msg.nodeId} (${ip}, ${ipInfo.country})`);
        return { nodeId: msg.nodeId };
    }
    selectNode(countryFilter) {
        const candidates = [...this.nodes.values()].filter(n => n.isAvailable &&
            n.trustScore >= shared_1.TRUST_SCORE.minimumToRoute &&
            n.bytesUsedToday < n.dailyCapBytes &&
            Date.now() - n.lastHeartbeat.getTime() < 30000 && // heartbeat within 30s
            (!countryFilter || n.country === countryFilter));
        if (candidates.length === 0)
            return null;
        // Sort: highest trust score first, then lowest bytes used today
        candidates.sort((a, b) => {
            if (b.trustScore !== a.trustScore)
                return b.trustScore - a.trustScore;
            return a.bytesUsedToday - b.bytesUsedToday;
        });
        return candidates[0];
    }
    getSocketForNode(nodeId) {
        return this.nodeIdToSocket.get(nodeId);
    }
    getNodeBySocket(socketId) {
        return this.nodes.get(socketId);
    }
    async handleHeartbeat(socketId, msg) {
        const node = this.nodes.get(socketId);
        if (!node)
            return;
        node.lastHeartbeat = new Date();
        node.bytesUsedToday = msg.bytesUsedToday;
        // Auto-pause if on mobile data and wifiOnly mode
        if (node.wifiOnly && !msg.wifiConnected) {
            node.isAvailable = false;
        }
        else if (msg.bytesUsedToday >= node.dailyCapBytes) {
            node.isAvailable = false;
        }
        else {
            node.isAvailable = true;
        }
    }
    async pauseNode(socketId, reason) {
        const node = this.nodes.get(socketId);
        if (node)
            node.isAvailable = false;
    }
    async resumeNode(socketId) {
        const node = this.nodes.get(socketId);
        if (node)
            node.isAvailable = true;
    }
    async removeNode(socketId) {
        const node = this.nodes.get(socketId);
        if (!node)
            return;
        // End session in DB
        if (node.sessionId) {
            await this.db.endSession(node.sessionId, node.bytesUsedToday);
        }
        this.nodes.delete(socketId);
        this.nodeIdToSocket.delete(node.nodeId);
        console.log(`Node disconnected: ${node.nodeId}`);
    }
    async recordSuccessfulRequest(nodeId, bytes) {
        const socketId = this.nodeIdToSocket.get(nodeId);
        if (!socketId)
            return;
        const node = this.nodes.get(socketId);
        if (!node)
            return;
        node.bytesUsedToday += bytes;
        // Increment trust score (capped at 100)
        const newTrust = Math.min(100, node.trustScore + shared_1.TRUST_SCORE.perSuccessfulRequest);
        node.trustScore = newTrust;
        await this.db.updateTrustScore(nodeId, newTrust);
    }
    async flagFraud(nodeId, reason) {
        const socketId = this.nodeIdToSocket.get(nodeId);
        if (socketId) {
            const node = this.nodes.get(socketId);
            if (node) {
                node.trustScore = Math.max(0, node.trustScore + shared_1.TRUST_SCORE.perConfirmedFraud);
                if (node.trustScore === 0)
                    node.isAvailable = false;
            }
        }
        await this.db.flagNode(nodeId, reason);
    }
    getActiveNodeCount() {
        return [...this.nodes.values()].filter(n => n.isAvailable).length;
    }
    cleanStaleNodes() {
        const staleThreshold = 60000; // 60 seconds
        for (const [socketId, node] of this.nodes.entries()) {
            if (Date.now() - node.lastHeartbeat.getTime() > staleThreshold) {
                this.removeNode(socketId);
            }
        }
    }
    scheduleDailyReset() {
        const now = new Date();
        const midnight = new Date(now);
        midnight.setUTCHours(24, 0, 0, 0);
        const msUntilMidnight = midnight.getTime() - now.getTime();
        setTimeout(() => {
            for (const node of this.nodes.values()) {
                node.bytesUsedToday = 0;
                node.isAvailable = true;
            }
            setInterval(() => {
                for (const node of this.nodes.values()) {
                    node.bytesUsedToday = 0;
                    node.isAvailable = true;
                }
            }, 86400000);
        }, msUntilMidnight);
    }
}
exports.NodePoolManager = NodePoolManager;
//# sourceMappingURL=NodePoolManager.js.map