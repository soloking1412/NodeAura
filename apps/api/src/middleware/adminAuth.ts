import crypto from 'crypto';
import express from 'express';
import { logger } from '../../../gateway/src/Logger';

const ADMIN_IP_WHITELIST = (
  process.env.ADMIN_IP_WHITELIST || 'localhost,127.0.0.1'
)
  .split(',')
  .map((ip) => ip.trim());

interface FailedAttempt {
  count: number;
  timestamp: number;
}

const FAILED_ATTEMPTS = new Map<string, FailedAttempt>();
const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION = 15 * 60 * 1000; // 15 minutes

/**
 * Admin Authentication Middleware
 * - IP whitelisting
 * - Rate limiting with lockout
 * - Timing-safe secret comparison
 * - Security logging
 */
export const adminAuth = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void => {
  try {
    // 1. Extract client IP
    const clientIP =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
      req.socket.remoteAddress ||
      'unknown';

    // 2. Verify IP is whitelisted
    if (!ADMIN_IP_WHITELIST.includes(clientIP) && clientIP !== 'unknown') {
      logger.warn('UNAUTHORIZED_IP_ACCESS_ATTEMPT', {
        ip: clientIP,
        endpoint: req.path,
        method: req.method,
      });

      res.status(403).json({
        error: 'Unauthorized IP address',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // 3. Check rate limiting
    const attempt = FAILED_ATTEMPTS.get(clientIP);

    if (attempt && attempt.count >= MAX_ATTEMPTS) {
      const timeSinceLock = Date.now() - attempt.timestamp;

      if (timeSinceLock < LOCKOUT_DURATION) {
        logger.warn('ADMIN_ACCOUNT_LOCKED', {
          ip: clientIP,
          duration: Math.ceil((LOCKOUT_DURATION - timeSinceLock) / 1000),
        });

        res.status(429).json({
          error: 'Too many failed attempts. Account locked.',
          retryAfter: Math.ceil(
            (LOCKOUT_DURATION - timeSinceLock) / 1000
          ),
          timestamp: new Date().toISOString(),
        });
        return;
      } else {
        FAILED_ATTEMPTS.delete(clientIP);
      }
    }

    // 4. Validate provided key
    const providedKey = req.headers['x-admin-key'];
    const expectedKey = process.env.ADMIN_SECRET_KEY;

    if (!providedKey || !expectedKey) {
      // Record failed attempt
      FAILED_ATTEMPTS.set(clientIP, {
        count: (attempt?.count || 0) + 1,
        timestamp: Date.now(),
      });

      logger.warn('ADMIN_AUTH_MISSING_CREDENTIALS', {
        ip: clientIP,
        endpoint: req.path,
      });

      res.status(403).json({ error: 'Missing authentication credentials' });
      return;
    }

    // 5. Timing-safe comparison (prevent timing attacks)
    let isMatch = false;
    try {
      const buffered1 = Buffer.from(String(providedKey));
      const buffered2 = Buffer.from(expectedKey);

      // Both must be same length for timingSafeEqual
      if (buffered1.length === buffered2.length) {
        isMatch = crypto.timingSafeEqual(buffered1, buffered2);
      }
    } catch (err) {
      // timingSafeEqual threw (lengths didn't match)
      isMatch = false;
    }

    if (!isMatch) {
      // Record failed attempt
      const newCount = (attempt?.count || 0) + 1;
      FAILED_ATTEMPTS.set(clientIP, {
        count: newCount,
        timestamp: Date.now(),
      });

      logger.warn('ADMIN_AUTH_INVALID_KEY', {
        ip: clientIP,
        endpoint: req.path,
        attemptNumber: newCount,
      });

      res.status(403).json({ error: 'Invalid authentication key' });
      return;
    }

    // 6. Success: Reset failed attempts and log access
    FAILED_ATTEMPTS.delete(clientIP);

    logger.warn('ADMIN_AUTH_SUCCESS', {
      ip: clientIP,
      endpoint: req.path,
      method: req.method,
      timestamp: new Date().toISOString(),
    });

    // Attach admin info to request for audit logging
    (req as any).adminIP = clientIP;
    (req as any).adminAccessTime = new Date();

    next();
  } catch (error) {
    logger.warn('ADMIN_AUTH_ERROR', {
      error: error instanceof Error ? error.message : String(error),
    });

    res.status(500).json({ error: 'Internal authentication error' });
  }
};

/**
 * Audit log all admin actions
 */
export const auditAdminAction = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void => {
  const originalSend = res.send;

  res.send = function (data: any) {
    logger.warn('ADMIN_ACTION_LOG', {
      ip: (req as any).adminIP,
      endpoint: req.path,
      method: req.method,
      status: res.statusCode,
      timestamp: (req as any).adminAccessTime,
      duration: Date.now() - (req as any).adminAccessTime.getTime(),
    });

    res.send = originalSend;
    return res.send(data);
  };

  next();
};
