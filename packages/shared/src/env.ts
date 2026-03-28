import { z } from 'zod';

/**
 * Environment variable validation schema
 * Ensures all required variables are present and have correct format
 */
const envSchema = z.object({
  // ========================================================================
  // DATABASE
  // ========================================================================
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (url) => url.includes('postgresql'),
      'DATABASE_URL must be a PostgreSQL URL'
    ),
  DATABASE_CA_CERT: z.string().optional(),

  // ========================================================================
  // SECURITY & SECRETS
  // ========================================================================
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  ADMIN_SECRET_KEY: z
    .string()
    .min(32, 'ADMIN_SECRET_KEY must be at least 32 characters')
    .describe('Admin authentication key (use: openssl rand -hex 32)'),
  ADMIN_IP_WHITELIST: z
    .string()
    .optional()
    .describe('Comma-separated list of admin IP addresses'),

  // ========================================================================
  // PAYMENT INTEGRATIONS
  // ========================================================================
  STRIPE_SECRET_KEY: z
    .string()
    .startsWith('sk_', 'Invalid Stripe secret key format')
    .min(10),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .startsWith('whsec_', 'Invalid Stripe webhook secret format')
    .min(10),
  PAYPAL_CLIENT_ID: z
    .string()
    .min(10, 'Invalid PayPal Client ID')
    .describe('PayPal API Client ID'),
  PAYPAL_CLIENT_SECRET: z
    .string()
    .min(32, 'Invalid PayPal Client Secret')
    .describe('PayPal API Client Secret'),
  RAZORPAY_KEY_ID: z
    .string()
    .min(10, 'Invalid Razorpay Key ID')
    .describe('Razorpay API Key'),
  RAZORPAY_KEY_SECRET: z
    .string()
    .min(32, 'Invalid Razorpay Key Secret')
    .describe('Razorpay API Secret'),
  RAZORPAY_ACCOUNT_NUMBER: z
    .string()
    .optional()
    .describe('Razorpay X Account Number for payouts'),
  COINBASE_COMMERCE_API_KEY: z
    .string()
    .min(20, 'Invalid Coinbase Commerce API Key')
    .describe('Coinbase Commerce API Key'),
  COINBASE_COMMERCE_WEBHOOK_SECRET: z
    .string()
    .min(20, 'Invalid Coinbase Commerce Webhook Secret')
    .describe('Coinbase Commerce Webhook Secret'),
  RUNA_API_KEY: z
    .string()
    .min(10, 'Invalid Runa API Key')
    .optional()
    .describe('Runa.io API Key for gift card distribution'),
  RUNA_FLIPKART_PRODUCT_ID: z
    .string()
    .optional()
    .describe('Runa Flipkart Product ID'),

  // ========================================================================
  // BLOCKCHAIN & CONTRACTS
  // ========================================================================
  DEPLOYER_PRIVATE_KEY: z
    .string()
    .regex(/^0x[a-f0-9]{64}$/i, 'Invalid private key format (must be 0x followed by 64 hex chars)')
    .describe('Private key for contract deployment (0x...)'),
  USDC_ADDRESS: z
    .string()
    .regex(/^0x[a-f0-9]{40}$/i, 'Invalid USDC address format')
    .describe('USDC contract address on peaq'),
  PAYOUTS_CONTRACT_ADDRESS: z
    .string()
    .regex(/^0x[a-f0-9]{40}$/i, 'Invalid contract address format')
    .describe('NodeAuraPayouts contract address'),
  PEAQ_RPC_URL: z
    .string()
    .url('Invalid RPC URL')
    .describe('peaq EVM RPC endpoint'),

  // ========================================================================
  // PUBLIC BLOCKCHAIN CONFIG (safe to expose)
  // ========================================================================
  NEXT_PUBLIC_PEAQ_RPC: z
    .string()
    .url('Invalid RPC URL')
    .optional(),
  NEXT_PUBLIC_USDC_ADDRESS: z
    .string()
    .regex(/^0x[a-f0-9]{40}$/i, 'Invalid USDC address')
    .optional(),
  NEXT_PUBLIC_PAYOUTS_CONTRACT: z
    .string()
    .regex(/^0x[a-f0-9]{40}$/i, 'Invalid contract address')
    .optional(),
  NEXT_PUBLIC_CHAIN_ID: z
    .string()
    .default('3338')
    .describe('peaq mainnet chain ID (3338) or testnet (9990)'),

  // ========================================================================
  // GATEWAY & API CONFIGURATION
  // ========================================================================
  NEXT_PUBLIC_GATEWAY_WS: z
    .string()
    .startsWith('wss://', 'Gateway WebSocket must use wss:// (secure)')
    .or(z.string().startsWith('ws://', 'ws:// only allowed in development'))
    .describe('WebSocket gateway URL'),
  API_URL: z
    .string()
    .url('Invalid API URL')
    .describe('API base URL'),
  GATEWAY_URL: z
    .string()
    .optional()
    .describe('Gateway base URL'),

  // ========================================================================
  // CORS & NETWORKING
  // ========================================================================
  CORS_ORIGIN: z
    .string()
    .optional()
    .describe('CORS origin (auto-detected if not set)'),
  ADDITIONAL_CORS_ORIGINS: z
    .string()
    .optional()
    .describe('Additional CORS origins (comma-separated)'),

  // ========================================================================
  // REDIS (Optional but recommended for production)
  // ========================================================================
  REDIS_URL: z
    .string()
    .url('Invalid Redis URL')
    .optional()
    .describe('Redis connection URL (optional, uses in-memory fallback)'),
  REDIS_PASSWORD: z
    .string()
    .optional(),

  // ========================================================================
  // LOGGING & MONITORING
  // ========================================================================
  LOG_LEVEL: z
    .enum(['debug', 'info', 'warn', 'error'])
    .default('info')
    .describe('Logging level'),
  LOG_SERVICE_URL: z
    .string()
    .url('Invalid logging service URL')
    .optional()
    .describe('External logging service (Datadog, Sentry, etc.)'),
  DATADOG_API_KEY: z
    .string()
    .optional()
    .describe('Datadog API key for monitoring'),

  // ========================================================================
  // IP QUALITY SCORE (Residential IP verification)
  // ========================================================================
  IPQS_API_KEY: z
    .string()
    .min(10, 'Invalid IPQualityScore API Key')
    .describe('IPQualityScore API key for IP verification'),

  // ========================================================================
  // BITTENSOR (Plan B - optional)
  // ========================================================================
  BITTENSOR_NETUID: z
    .string()
    .optional()
    .describe('Bittensor subnet UID'),
  BITTENSOR_WALLET_NAME: z
    .string()
    .optional()
    .describe('Bittensor wallet name'),
  BITTENSOR_HOTKEY_NAME: z
    .string()
    .optional()
    .describe('Bittensor hotkey name'),
  BITTENSOR_NETWORK: z
    .enum(['mainnet', 'testnet'])
    .optional()
    .default('mainnet'),
  BITTENSOR_VALIDATOR_WEIGHTS_PATH: z
    .string()
    .optional()
    .default('./validator_weights.json'),

  // ========================================================================
  // SECURITY HEADERS & POLICIES
  // ========================================================================
  CSP_REPORT_URI: z
    .string()
    .url('Invalid CSP report URI')
    .optional()
    .describe('Content Security Policy report endpoint'),
  CT_REPORT_URI: z
    .string()
    .url('Invalid CT report URI')
    .optional()
    .describe('Certificate Transparency report endpoint'),
  CSP_REPORT_ONLY: z
    .string()
    .optional()
    .describe('Set to "true" to enable CSP report-only mode'),

  // ========================================================================
  // PRICING & ECONOMICS
  // ========================================================================
  USDC_DECIMALS: z
    .string()
    .default('6')
    .describe('USDC has 6 decimals'),
  MIN_WITHDRAWAL_USDC: z
    .string()
    .default('1000000')
    .describe('Minimum withdrawal: 1 USDC (in 6-decimal units)'),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates and returns parsed environment variables
 * Throws error if validation fails
 */
export const validateEnv = (): Env => {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const formatted = parsed.error.flatten();

    console.error('❌ ============================================');
    console.error('❌ ENVIRONMENT VALIDATION FAILED');
    console.error('❌ ============================================\n');

    // Show field errors
    if (formatted.fieldErrors && Object.keys(formatted.fieldErrors).length > 0) {
      console.error('MISSING OR INVALID FIELDS:');
      for (const [field, errors] of Object.entries(formatted.fieldErrors)) {
        console.error(`  ❌ ${field}`);
        if (errors && errors.length > 0) {
          for (const error of errors) {
            console.error(`     ${error}`);
          }
        }
      }
    }

    console.error('\nPLEASE FIX THE ABOVE ERRORS IN YOUR .env FILE\n');

    process.exit(1);
  }

  // Additional validation rules
  if (parsed.data.NODE_ENV === 'production') {
    // In production, enforce strict security
    if (!parsed.data.DATABASE_CA_CERT) {
      console.warn('⚠️  WARNING: DATABASE_CA_CERT not set in production');
    }

    if (parsed.data.NEXT_PUBLIC_GATEWAY_WS?.startsWith('ws://')) {
      console.error('❌ ERROR: Gateway must use wss:// (secure WebSocket) in production');
      process.exit(1);
    }

    if (parsed.data.API_URL?.startsWith('http://')) {
      console.error('❌ ERROR: API must use https:// in production');
      process.exit(1);
    }
  }

  console.log('✅ Environment variables validated successfully');

  return parsed.data as Env;
};

/**
 * Validate specific environment variable
 */
export const validateEnvVar = (name: string, value: any): boolean => {
  const schemaEntries = Object.entries(envSchema.shape).filter(([key]) => key === name);
  if (schemaEntries.length === 0) return false;
  const [key, validator] = schemaEntries[0];
  const result = (validator as any).safeParse(value);
  return result.success;
};

/**
 * Get environment variable with type safety
 */
export const getEnv = (key: keyof Env): any => {
  const env = validateEnv();
  return env[key];
};

/**
 * Check if running in production
 */
export const isProduction = (): boolean => {
  return process.env.NODE_ENV === 'production';
};

/**
 * Check if running in development
 */
export const isDevelopment = (): boolean => {
  return process.env.NODE_ENV === 'development';
};

export default {
  validateEnv,
  validateEnvVar,
  getEnv,
  isProduction,
  isDevelopment,
};
