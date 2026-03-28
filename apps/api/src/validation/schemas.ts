import { z } from 'zod';

// ============================================================================
// AUTH & CUSTOMER
// ============================================================================

export const createCustomerSchema = z.object({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must be at most 100 characters')
    .trim(),
  email: z
    .string()
    .email('Invalid email address')
    .toLowerCase(),
  plan: z.enum(['starter', 'pro', 'enterprise'], {
    errorMap: () => ({ message: 'Invalid plan type' }),
  }),
  initialBalanceUsd: z
    .number()
    .min(0, 'Balance must be non-negative')
    .max(1000000, 'Balance exceeds maximum'),
});

export const updateCustomerSchema = z.object({
  customerId: z.string().uuid('Invalid customer ID'),
  name: z
    .string()
    .min(2)
    .max(100)
    .trim()
    .optional(),
  plan: z.enum(['starter', 'pro', 'enterprise']).optional(),
});

// ============================================================================
// PAYOUT & PAYMENT
// ============================================================================

export const updatePayoutSettingsSchema = z.object({
  nodeId: z.string().uuid('Invalid node ID'),
  method: z.enum(['usdc', 'paypal', 'upi', 'giftcard'], {
    errorMap: () => ({ message: 'Invalid payout method' }),
  }),
  destination: z
    .string()
    .min(1, 'Destination is required')
    .refine(
      (val) => {
        // Ethereum address: 0x...
        if (val.match(/^0x[a-f0-9]{40}$/i)) return true;
        // Email: for PayPal and gift cards
        if (val.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) return true;
        // UPI VPA: username@bankcode
        if (val.match(/^[a-zA-Z0-9._-]+@[a-zA-Z0-9]{3,}$/)) return true;
        return false;
      },
      {
        message:
          'Invalid destination format (must be Ethereum address, email, or UPI VPA)',
      }
    ),
});

export const withdrawalRequestSchema = z.object({
  customerId: z.string().uuid(),
  amount: z
    .number()
    .positive('Amount must be positive')
    .max(1000000, 'Amount exceeds maximum'),
  method: z.enum(['bank_transfer', 'wallet', 'check']),
});

// ============================================================================
// WEBHOOK & PAYMENT INTEGRATION
// ============================================================================

export const stripeWebhookSchema = z.object({
  id: z.string(),
  type: z.string(),
  data: z.object({
    object: z.object({
      id: z.string(),
      amount_total: z.number().positive(),
      currency: z.string().length(3),
      metadata: z.record(z.string()).optional(),
      status: z.string(),
    }),
  }),
});

export const coinbaseWebhookSchema = z.object({
  id: z.string(),
  type: z.enum(['charge:confirmed', 'charge:failed', 'charge:pending']),
  data: z.object({
    id: z.string(),
    code: z.string(),
    amount: z.object({
      amount: z.string(),
      currency: z.string(),
    }),
    metadata: z.record(z.string()).optional(),
  }),
});

export const checkoutSessionSchema = z.object({
  customerId: z.string().uuid(),
  amountUsd: z
    .number()
    .min(1, 'Minimum amount is $1')
    .max(100000, 'Maximum amount is $100,000'),
  currency: z.enum(['usd', 'usdc', 'eth']).default('usd'),
  metadata: z.record(z.string()).optional(),
});

// ============================================================================
// API & PROXY REQUESTS
// ============================================================================

export const proxyRequestSchema = z.object({
  url: z
    .string()
    .url('Invalid URL')
    .refine(
      (url) => {
        // Block internal/private IPs
        try {
          const urlObj = new URL(url);
          const hostname = urlObj.hostname;
          // Reject localhost, 127.0.0.1, private ranges, etc.
          if (
            ['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname) ||
            hostname.startsWith('192.168.') ||
            hostname.startsWith('10.') ||
            hostname.startsWith('172.')
          ) {
            return false;
          }
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Cannot proxy to private/internal addresses' }
    ),
  method: z
    .enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD'])
    .default('GET'),
  headers: z.record(z.string()).optional(),
  body: z
    .union([z.string(), z.object({}).passthrough()])
    .optional(),
  timeout: z
    .number()
    .min(1000, 'Minimum timeout 1s')
    .max(30000, 'Maximum timeout 30s')
    .default(10000),
});

// ============================================================================
// NODE & NETWORK OPERATIONS
// ============================================================================

export const registerNodeSchema = z.object({
  nodeId: z.string().uuid(),
  walletAddress: z
    .string()
    .regex(/^0x[a-f0-9]{40}$/i, 'Invalid Ethereum address'),
  peaqMachineDid: z.string().min(10),
  ipAddress: z.string().ip('Invalid IP address'),
  isp: z.string().min(1).max(100),
  isResidential: z.boolean(),
  bandwidthMbps: z
    .number()
    .min(1, 'Minimum 1 Mbps')
    .max(10000, 'Maximum 10000 Mbps'),
  deviceInfo: z.object({
    manufacturer: z.string(),
    model: z.string(),
    osVersion: z.string(),
  }),
});

export const updateNodeStatusSchema = z.object({
  nodeId: z.string().uuid(),
  status: z.enum(['online', 'offline', 'paused']),
  lastSeen: z.string().datetime(),
});

// ============================================================================
// LABELING & AI TASKS
// ============================================================================

export const createLabelingTaskSchema = z.object({
  customerId: z.string().uuid(),
  taskType: z.enum(['image_label', 'text_classify', 'sentiment', 'ocr_verify']),
  taskCount: z
    .number()
    .min(1, 'Minimum 1 task')
    .max(10000, 'Maximum 10000 tasks'),
  imageUrl: z.string().url().optional(),
  text: z.string().optional(),
  options: z.array(z.string()).optional(),
  metadata: z.record(z.string()).optional(),
});

export const submitTaskResponseSchema = z.object({
  taskId: z.string().uuid(),
  nodeId: z.string().uuid(),
  response: z.union([z.string(), z.number(), z.boolean()]),
  confidence: z
    .number()
    .min(0, 'Minimum confidence 0')
    .max(100, 'Maximum confidence 100')
    .optional(),
  responseTime: z
    .number()
    .min(1000, 'Response too fast (likely bot)')
    .max(3600000, 'Response too slow (>1 hour)'),
});

export const getLabelingResultsSchema = z.object({
  taskId: z.string().uuid(),
  includeResponses: z.boolean().default(false),
});

// ============================================================================
// REFERRAL & REWARDS
// ============================================================================

export const referralClaimSchema = z.object({
  referrerId: z.string().uuid(),
  refereeId: z.string().uuid(),
  amount: z
    .number()
    .positive('Amount must be positive')
    .max(100000, 'Amount exceeds maximum'),
});

export const rewardEpochSchema = z.object({
  epochNumber: z.number().int().positive(),
  totalRevenueUsd: z
    .number()
    .positive('Revenue must be positive'),
  nodeCount: z
    .number()
    .int()
    .positive('Must have at least 1 node'),
});

// ============================================================================
// ADMIN OPERATIONS
// ============================================================================

export const adminCreateCustomerSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  email: z.string().email().toLowerCase(),
  plan: z.enum(['starter', 'pro', 'enterprise']),
  initialBalanceUsd: z
    .number()
    .min(0)
    .max(1000000),
  metadata: z.record(z.string()).optional(),
});

export const adminAdjustBalanceSchema = z.object({
  customerId: z.string().uuid(),
  amount: z.number().min(-1000000).max(1000000),
  reason: z.string().min(5).max(500),
  auditLog: z.boolean().default(true),
});

export const adminSlashNodeSchema = z.object({
  nodeId: z.string().uuid(),
  reason: z.enum([
    'fraud',
    'low_quality',
    'offline',
    'abuse',
    'policy_violation',
  ]),
  slashPercentage: z
    .number()
    .min(1, 'Minimum 1%')
    .max(100, 'Maximum 100%'),
  notes: z.string().max(500).optional(),
});

// ============================================================================
// UTILITY: Parse & Validate
// ============================================================================

export const validateInput = <T>(schema: z.ZodSchema<T>, data: unknown) => {
  const result = schema.safeParse(data);
  return {
    success: result.success,
    data: result.success ? result.data : null,
    errors: result.success ? null : result.error.flatten(),
  };
};
