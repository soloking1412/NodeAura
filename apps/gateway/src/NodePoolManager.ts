import { Socket } from 'socket.io';
import { PhoneNode, TRUST_SCORE } from '@nodeaura/shared';
import { Database } from './Database';
import { IpVerifier } from './IpVerifier';
import { v4 as uuid } from 'uuid';

export class NodePoolManager {
  // In-memory node pool for fast routing
  private nodes: Map<string, PhoneNode> = new Map(); // socketId → PhoneNode
  private nodeIdToSocket: Map<string, string> = new Map(); // nodeId → socketId

  constructor(private db: Database, private ipVerifier: IpVerifier) {
    // Reset stale nodes on startup
    setInterval(() => this.cleanStaleNodes(), 30_000);
    // Reset daily byte counters at midnight UTC
    this.scheduleDailyReset();
  }

  async registerNode(socket: Socket, msg: any): Promise<{ nodeId: string }> {
    const ip = socket.handshake.headers['x-forwarded-for'] as string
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
        trustScore: TRUST_SCORE.initial,
        registeredAt: new Date(),
      });
    }

    // If trust score too low, reject
    if (dbNode.trust_score < TRUST_SCORE.minimumToRoute) {
      throw new Error('Trust score too low. Contact support.');
    }

    const sessionId = uuid();
    const node: PhoneNode = {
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
      trustScore: dbNode.trust_score || TRUST_SCORE.initial,
      isAvailable: true,
      wifiOnly: msg.wifiOnly ?? true,
      lastHeartbeat: new Date(),
      registeredAt: new Date(dbNode.registered_at),
      sessionId,
      payoutMethod: (dbNode.payout_method as any) || 'usdc',
      payoutDestination: dbNode.payout_destination || '',
    };

    this.nodes.set(socket.id, node);
    this.nodeIdToSocket.set(msg.nodeId, socket.id);

    // Record session start
    await this.db.startSession(sessionId, msg.nodeId);

    console.log(`Node registered: ${msg.nodeId} (${ip}, ${ipInfo.country})`);
    return { nodeId: msg.nodeId };
  }

  selectNode(countryFilter?: string): PhoneNode | null {
    const candidates = [...this.nodes.values()].filter(n =>
      n.isAvailable &&
      n.trustScore >= TRUST_SCORE.minimumToRoute &&
      n.bytesUsedToday < n.dailyCapBytes &&
      Date.now() - n.lastHeartbeat.getTime() < 30_000 && // heartbeat within 30s
      (!countryFilter || n.country === countryFilter)
    );

    if (candidates.length === 0) return null;

    // Sort: highest trust score first, then lowest bytes used today
    candidates.sort((a, b) => {
      if (b.trustScore !== a.trustScore) return b.trustScore - a.trustScore;
      return a.bytesUsedToday - b.bytesUsedToday;
    });

    return candidates[0];
  }

  getSocketForNode(nodeId: string): string | undefined {
    return this.nodeIdToSocket.get(nodeId);
  }

  getNodeBySocket(socketId: string): PhoneNode | undefined {
    return this.nodes.get(socketId);
  }

  async handleHeartbeat(socketId: string, msg: any) {
    const node = this.nodes.get(socketId);
    if (!node) return;

    node.lastHeartbeat = new Date();
    node.bytesUsedToday = msg.bytesUsedToday;

    // Auto-pause if on mobile data and wifiOnly mode
    if (node.wifiOnly && !msg.wifiConnected) {
      node.isAvailable = false;
    } else if (msg.bytesUsedToday >= node.dailyCapBytes) {
      node.isAvailable = false;
    } else {
      node.isAvailable = true;
    }
  }

  async pauseNode(socketId: string, reason: string) {
    const node = this.nodes.get(socketId);
    if (node) node.isAvailable = false;
  }

  async resumeNode(socketId: string) {
    const node = this.nodes.get(socketId);
    if (node) node.isAvailable = true;
  }

  async removeNode(socketId: string) {
    const node = this.nodes.get(socketId);
    if (!node) return;

    // End session in DB
    if (node.sessionId) {
      await this.db.endSession(node.sessionId, node.bytesUsedToday);
    }

    this.nodes.delete(socketId);
    this.nodeIdToSocket.delete(node.nodeId);
    console.log(`Node disconnected: ${node.nodeId}`);
  }

  async recordSuccessfulRequest(nodeId: string, bytes: number) {
    const socketId = this.nodeIdToSocket.get(nodeId);
    if (!socketId) return;
    const node = this.nodes.get(socketId);
    if (!node) return;

    node.bytesUsedToday += bytes;

    // Increment trust score (capped at 100)
    const newTrust = Math.min(100, node.trustScore + TRUST_SCORE.perSuccessfulRequest);
    node.trustScore = newTrust;
    await this.db.updateTrustScore(nodeId, newTrust);
  }

  async flagFraud(nodeId: string, reason: string) {
    const socketId = this.nodeIdToSocket.get(nodeId);
    if (socketId) {
      const node = this.nodes.get(socketId);
      if (node) {
        node.trustScore = Math.max(0, node.trustScore + TRUST_SCORE.perConfirmedFraud);
        if (node.trustScore === 0) node.isAvailable = false;
      }
    }
    await this.db.flagNode(nodeId, reason);
  }

  getActiveNodeCount(): number {
    return [...this.nodes.values()].filter(n => n.isAvailable).length;
  }

  private cleanStaleNodes() {
    const staleThreshold = 60_000; // 60 seconds
    for (const [socketId, node] of this.nodes.entries()) {
      if (Date.now() - node.lastHeartbeat.getTime() > staleThreshold) {
        this.removeNode(socketId);
      }
    }
  }

  private scheduleDailyReset() {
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
      }, 86_400_000);
    }, msUntilMidnight);
  }
}
