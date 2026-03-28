import { createClient, RedisClientType } from 'redis';
import { logger } from './Logger';

class RedisCache {
  private client: RedisClientType | null = null;
  private connected = false;

  async connect() {
    try {
      this.client = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' }) as RedisClientType;
      this.client.on('error', (err) => logger.warn('Redis error', { err: err.message }));
      this.client.on('connect', () => { this.connected = true; });
      this.client.on('disconnect', () => { this.connected = false; });
      await this.client.connect();
      logger.info('Redis connected');
    } catch (err: any) {
      logger.warn('Redis unavailable — running without cache', { err: err.message });
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.connected || !this.client) return null;
    try {
      const val = await this.client.get(key);
      return val ? JSON.parse(val) : null;
    } catch { return null; }
  }

  async set(key: string, value: any, ttlSeconds = 300): Promise<void> {
    if (!this.connected || !this.client) return;
    try {
      await this.client.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch {}
  }

  async del(key: string): Promise<void> {
    if (!this.connected || !this.client) return;
    try { await this.client.del(key); } catch {}
  }

  async incr(key: string, ttlSeconds = 60): Promise<number> {
    if (!this.connected || !this.client) return 0;
    try {
      const val = await this.client.incr(key);
      if (val === 1) await this.client.expire(key, ttlSeconds);
      return val;
    } catch { return 0; }
  }

  isConnected() { return this.connected; }
}

export const cache = new RedisCache();
