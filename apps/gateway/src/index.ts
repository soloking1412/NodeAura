import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import helmet from 'helmet';
import cors from 'cors';
import { NodePoolManager } from './NodePoolManager';
import { ProxyRouter } from './ProxyRouter';
import { IpVerifier } from './IpVerifier';
import { Database } from './Database';
import { RewardCalculator } from './RewardCalculator';
import { cache } from './RedisCache';
import { logger } from './Logger';

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('http', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms: Date.now() - start,
      ip: req.ip,
    });
  });
  next();
});

const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: { origin: process.env.CORS_ORIGIN || '*' },
  pingInterval: 10000,
  pingTimeout: 5000,
  maxHttpBufferSize: 1e6, // 1MB max message
});

const db = new Database();
const ipVerifier = new IpVerifier(process.env.IPQS_API_KEY!);
const nodePool = new NodePoolManager(db, ipVerifier);
const proxyRouter = new ProxyRouter(nodePool, db);
const rewardCalc = new RewardCalculator(db);

proxyRouter.setIo(io);

// ─── WebSocket: Phone Node Connections ────────────────────────────────────────

io.on('connection', (socket) => {
  const ip = socket.handshake.headers['x-forwarded-for'] as string || socket.handshake.address;
  logger.info('ws_connect', { socketId: socket.id, ip });

  socket.on('REGISTER', async (msg) => {
    try {
      // Validate message shape
      if (!msg?.nodeId || !msg?.walletAddress) {
        socket.emit('REGISTERED', { success: false, error: 'Missing nodeId or walletAddress' });
        return socket.disconnect();
      }
      const result = await nodePool.registerNode(socket, msg);
      socket.emit('REGISTERED', { success: true, nodeId: result.nodeId });
      logger.info('node_registered', { nodeId: result.nodeId });
    } catch (err: any) {
      logger.warn('node_register_failed', { err: err.message, ip });
      socket.emit('REGISTERED', { success: false, error: err.message });
      socket.disconnect();
    }
  });

  socket.on('HEARTBEAT', async (msg) => {
    await nodePool.handleHeartbeat(socket.id, msg);
    socket.emit('HEARTBEAT_ACK', { timestamp: Date.now() });
  });

  socket.on('PROXY_RESPONSE', async (msg) => {
    if (!msg?.requestId) return;
    await proxyRouter.handleResponse(msg);
  });

  socket.on('PROXY_ERROR', async (msg) => {
    if (!msg?.requestId) return;
    await proxyRouter.handleError(msg);
  });

  socket.on('PAUSE', async (msg) => {
    await nodePool.pauseNode(socket.id, msg?.reason || 'user');
  });

  socket.on('RESUME', async () => {
    await nodePool.resumeNode(socket.id);
  });

  socket.on('disconnect', async (reason) => {
    logger.info('ws_disconnect', { socketId: socket.id, reason });
    await nodePool.removeNode(socket.id);
  });

  socket.on('error', (err) => {
    logger.error('ws_error', { socketId: socket.id, err: err.message });
  });
});

// ─── HTTP Endpoints ────────────────────────────────────────────────────────────

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    activeNodes: nodePool.getActiveNodeCount(),
    redis: cache.isConnected(),
    uptime: Math.floor(process.uptime()),
  });
});

app.get('/metrics', (req, res) => {
  // Prometheus-compatible text format
  const activeNodes = nodePool.getActiveNodeCount();
  res.type('text/plain').send([
    `# HELP nodeaura_active_nodes Number of active nodes`,
    `# TYPE nodeaura_active_nodes gauge`,
    `nodeaura_active_nodes ${activeNodes}`,
    `# HELP nodeaura_uptime_seconds Process uptime`,
    `# TYPE nodeaura_uptime_seconds counter`,
    `nodeaura_uptime_seconds ${Math.floor(process.uptime())}`,
  ].join('\n'));
});

// ─── Error handling ────────────────────────────────────────────────────────────

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('unhandled_error', { err: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

process.on('unhandledRejection', (err: any) => {
  logger.error('unhandled_rejection', { err: err?.message });
});

process.on('uncaughtException', (err) => {
  logger.error('uncaught_exception', { err: err.message });
  process.exit(1);
});

// Graceful shutdown
const shutdown = async () => {
  logger.info('shutting_down');
  httpServer.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// ─── Startup ──────────────────────────────────────────────────────────────────

async function start() {
  await cache.connect();
  await db.migrate();
  logger.info('db_migrated');

  const PORT = parseInt(process.env.GATEWAY_PORT || '3001');
  httpServer.listen(PORT, () => {
    logger.info('gateway_started', { port: PORT, env: process.env.NODE_ENV });
  });
}

start().catch(err => {
  logger.error('startup_failed', { err: err.message });
  process.exit(1);
});

export { proxyRouter, nodePool };
