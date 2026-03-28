import { Request, Response, NextFunction } from 'express';
import { Database } from '../../../gateway/src/Database';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      customer: any;
    }
  }
}

const db = new Database();
const keyCache = new Map<string, any>(); // cache for 5 minutes

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] as string;
  if (!apiKey) return res.status(401).json({ error: 'Missing X-API-Key header' });

  // Check cache first
  if (keyCache.has(apiKey)) {
    req.customer = keyCache.get(apiKey);
    return next();
  }

  const customer = await db.getCustomerByApiKey(apiKey);
  if (!customer || !customer.is_active) {
    return res.status(401).json({ error: 'Invalid or inactive API key' });
  }

  keyCache.set(apiKey, customer);
  setTimeout(() => keyCache.delete(apiKey), 300_000);

  req.customer = customer;
  next();
}
