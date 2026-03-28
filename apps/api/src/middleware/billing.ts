import { Request, Response, NextFunction } from 'express';

export async function billingMiddleware(req: Request, res: Response, next: NextFunction) {
  const customer = req.customer;

  // Check customer has sufficient balance
  if (!customer) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Reject if balance is negative (delinquent)
  if (parseFloat(customer.balance_usd) < -1.0) {
    return res.status(402).json({
      error: 'Insufficient balance. Please top up your account.',
      balance: customer.balance_usd
    });
  }

  next();
}
