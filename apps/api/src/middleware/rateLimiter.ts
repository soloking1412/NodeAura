import rateLimit, { RateLimitRequestHandler } from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';

// Extend Express Request to include rateLimit property
declare global {
  namespace Express {
    interface Request {
      rateLimit?: {
        limit: number;
        current: number;
        remaining: number;
        resetTime?: number;
      };
    }
  }
}

/**
 * In-memory store for rate limiting when Redis is not available
 * For production, use Redis store
 */
class MemoryStore {
  private records: Map<string, { count: number; resetTime: number }> = new Map();

  increment(key: string, windowMs: number): { current: number; remaining: number } {
    const now = Date.now();
    let record = this.records.get(key);

    if (!record || now > record.resetTime) {
      record = { count: 0, resetTime: now + windowMs };
      this.records.set(key, record);
    }

    record.count++;

    return {
      current: record.count,
      remaining: Math.max(0, record.resetTime - now),
    };
  }

  reset(key: string): void {
    this.records.delete(key);
  }

  cleanup(): void {
    const now = Date.now();
    for (const [key, record] of this.records.entries()) {
      if (now > record.resetTime) {
        this.records.delete(key);
      }
    }
  }
}

const memoryStore = new MemoryStore();

// Clean up old records every 10 minutes
setInterval(() => {
  memoryStore.cleanup();
}, 10 * 60 * 1000);

// ============================================================================
// GLOBAL RATE LIMITER
// ============================================================================

export const globalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute per IP
  message: 'Too many requests from this IP address, please try again later',
  standardHeaders: true, // Return rate limit info in RateLimit-* headers
  legacyHeaders: false, // Disable X-RateLimit-* headers
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === '/health';
  },
  keyGenerator: (req) => {
    return req.ip || req.socket.remoteAddress || 'unknown';
  },
  handler: (req: Request, res: Response) => {
    const resetTime = req.rateLimit?.resetTime ?? Date.now() + 60000;
    res.status(429).json({
      error: 'Too many requests',
      retryAfter: Math.ceil(((resetTime as number) - Date.now()) / 1000),
    });
  },
});

// ============================================================================
// SENSITIVE ENDPOINTS LIMITER (Admin, Auth)
// ============================================================================

export const sensitiveEndpointLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per 15 minutes
  message: 'Too many requests to this endpoint, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false, // Count failed attempts too
  skipFailedRequests: false,
  keyGenerator: (req) => {
    // Rate limit by IP for sensitive endpoints
    return (
      (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
      req.socket.remoteAddress ||
      'unknown'
    );
  },
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      error: 'Too many attempts, please try again later',
      retryAfter: req.rateLimit?.resetTime
        ? Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
        : 900, // 15 minutes
    });
  },
});

// ============================================================================
// API KEY LIMITER
// ============================================================================

export const apiKeyLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 200, // 200 requests per minute per API key
  message: 'API rate limit exceeded',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const apiKey = req.headers['x-api-key'] as string;
    if (apiKey) {
      return `api_${apiKey}`;
    }
    return req.ip || 'unknown';
  },
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      error: 'API rate limit exceeded',
      retryAfter: req.rateLimit?.resetTime
        ? Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
        : 60,
    });
  },
});

// ============================================================================
// PROXY ENDPOINT LIMITER (Stricter for resource-intensive operations)
// ============================================================================

export const proxyLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // 100 proxy requests per minute
  message: 'Proxy rate limit exceeded',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const apiKey = req.headers['x-api-key'] as string;
    if (apiKey) {
      return `proxy_${apiKey}`;
    }
    return `proxy_${req.ip}`;
  },
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      error: 'Proxy rate limit exceeded',
      retryAfter: req.rateLimit?.resetTime
        ? Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
        : 60,
    });
  },
});

// ============================================================================
// PUBLIC ENDPOINT LIMITER (Generous for public endpoints)
// ============================================================================

export const publicEndpointLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 300, // 300 requests per minute
  message: 'Public endpoint rate limit exceeded',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.ip || 'unknown';
  },
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      error: 'Rate limit exceeded',
      retryAfter: req.rateLimit?.resetTime
        ? Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000)
        : 60,
    });
  },
});

// ============================================================================
// LABELING ENDPOINT LIMITER
// ============================================================================

export const labelingLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 50, // 50 requests per minute
  message: 'Labeling endpoint rate limit exceeded',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const apiKey = req.headers['x-api-key'] as string;
    if (apiKey) {
      return `labeling_${apiKey}`;
    }
    return req.ip || 'unknown';
  },
});

// ============================================================================
// CUSTOM RATE LIMITER FUNCTION
// ============================================================================

export const createCustomLimiter = (
  windowMs: number,
  max: number,
  identifier?: string
) => {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      return `${identifier}_${req.ip}`;
    },
  });
};

// ============================================================================
// DISTRIBUTED RATE LIMITING (when Redis is available)
// ============================================================================

let RedisStore: any;
let redisClient: any;

try {
  // Try to load Redis support if available
  const { createClient } = require('redis');
  const RedisStoreModule = require('rate-limit-redis');

  redisClient = createClient({
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  });

  RedisStore = RedisStoreModule;
  redisClient.on('error', (err: any) => {
    console.warn('[RATE LIMIT] Redis not available, using memory store:', err.message);
    RedisStore = null;
  });

  redisClient.connect();
} catch (err) {
  RedisStore = null;
}

// ============================================================================
// RATE LIMIT STATUS ENDPOINT (for debugging)
// ============================================================================

export const getRateLimitStatus = (req: Request, res: Response) => {
  const rateLimit = (req as any).rateLimit;

  if (!rateLimit) {
    return res.status(200).json({
      limit: null,
      current: null,
      remaining: null,
      resetTime: null,
    });
  }

  res.status(200).json({
    limit: rateLimit.limit,
    current: rateLimit.current,
    remaining: rateLimit.remaining,
    resetTime: new Date(rateLimit.resetTime),
  });
};

// ============================================================================
// SETUP RATE LIMITERS
// ============================================================================

export const setupRateLimiters = (app: any) => {
  // Apply global limiter to all routes
  app.use(globalLimiter);

  // Endpoint-specific limiters are applied in route definitions

  // Optionally expose rate limit status endpoint
  app.get('/rate-limit-status', (req: Request, res: Response) => {
    // Only for authenticated users in production
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    getRateLimitStatus(req, res);
  });
};

export default {
  globalLimiter,
  sensitiveEndpointLimiter,
  apiKeyLimiter,
  proxyLimiter,
  publicEndpointLimiter,
  labelingLimiter,
  createCustomLimiter,
};
