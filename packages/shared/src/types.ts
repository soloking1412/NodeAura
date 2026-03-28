// ─── Payout Method ────────────────────────────────────────────────────────────

export type PayoutMethod = 'usdc' | 'paypal' | 'upi' | 'giftcard';

// ─── Node Types ───────────────────────────────────────────────────────────────

export interface PhoneNode {
  nodeId: string;             // peaq Machine DID
  walletAddress: string;      // EVM wallet address (for USDC claims)
  socketId: string;           // active WebSocket connection ID
  externalIp: string;         // residential IP
  isp: string;                // e.g. "Airtel", "Jio"
  country: string;            // ISO 3166-1 alpha-2
  city: string;
  region: string;
  isResidential: boolean;     // verified by ipqualityscore
  bytesUsedToday: number;
  dailyCapBytes: number;      // user-set cap (default 500MB)
  trustScore: number;         // 0–100
  isAvailable: boolean;
  wifiOnly: boolean;
  lastHeartbeat: Date;
  registeredAt: Date;
  sessionId: string | null;
  payoutMethod: PayoutMethod;
  payoutDestination: string;  // wallet addr / PayPal email / UPI ID / email
}

export interface NodeSession {
  sessionId: string;
  nodeId: string;
  startedAt: Date;
  endedAt: Date | null;
  bytesTransferred: number;
  requestCount: number;
  earningsUsdc: string;       // USDC in 6-decimal units (e.g. "1500000" = $1.50)
}

// ─── Customer / B2B Types ─────────────────────────────────────────────────────

export interface B2BCustomer {
  customerId: string;
  name: string;
  email: string;
  apiKeyHash: string;         // bcrypt hash of API key
  plan: 'starter' | 'growth' | 'enterprise';
  balanceUsd: number;
  monthlyGbUsed: number;
  stripeCustomerId: string | null;
  coinbaseCommerceId: string | null;
  createdAt: Date;
  isActive: boolean;
}

export interface ProxyRequest {
  requestId: string;
  customerId: string;
  nodeId: string;
  targetUrl: string;
  method: string;
  responseStatus: number;
  bytesTransferred: number;
  latencyMs: number;
  country: string | null;
  timestamp: Date;
  success: boolean;
  errorReason: string | null;
}

// ─── Reward / Epoch Types ─────────────────────────────────────────────────────

export interface RewardEpoch {
  epochId: number;
  startedAt: Date;
  endedAt: Date;
  totalBytesContributed: number;
  totalUsdcDistributed: string;  // 6-decimal USDC units
  totalRevenueUsd: number;
  nodeCount: number;
  txHash: string | null;
  status: 'pending' | 'calculating' | 'distributed' | 'failed';
}

export interface NodeReward {
  epochId: number;
  nodeId: string;
  walletAddress: string;
  bytesContributed: number;
  sharePercent: number;
  usdcEarned: string;            // 6-decimal USDC units
  usdValue: number;
  txHash: string | null;
  claimedAt: Date | null;
  payoutMethod: PayoutMethod;
  payoutRef: string | null;      // tx hash / PayPal batch ID / Razorpay ref / gift card code
}

// ─── Labeling Task Types (Plan C) ─────────────────────────────────────────────

export type TaskType = 'image_label' | 'text_classify' | 'sentiment' | 'ocr_verify';

export interface LabelingTask {
  taskId: string;
  customerId: string;
  type: TaskType;
  payload: {
    imageUrl?: string;
    text?: string;
    question: string;
    options: string[];          // multiple choice options
  };
  pricePerTaskUsdc: number;     // 6-decimal — what B2B pays per label
  payoutPerTaskUsdc: number;    // 6-decimal — what node earns per label
  createdAt: Date;
  expiresAt: Date;
}

export interface TaskResponse {
  taskId: string;
  nodeId: string;
  answer: string;
  answeredAt: Date;
  earningsUsdc: number;         // 6-decimal
}

// ─── WebSocket Message Types ──────────────────────────────────────────────────

export type GatewayToNodeMessage =
  | { type: 'PROXY_REQUEST';  requestId: string; url: string; method: string; headers: Record<string, string>; body?: string }
  | { type: 'LABELING_TASK';  task: LabelingTask }
  | { type: 'HEARTBEAT_ACK';  timestamp: number }
  | { type: 'CONFIG_UPDATE';  dailyCapBytes: number }
  | { type: 'PAYOUT_UPDATE';  pendingUsdc: string }
  | { type: 'DISCONNECT';     reason: string };

export type NodeToGatewayMessage =
  | { type: 'REGISTER';       nodeId: string; walletAddress: string; wifiOnly: boolean; dailyCapBytes: number; payoutMethod: PayoutMethod; payoutDestination: string }
  | { type: 'HEARTBEAT';      bytesUsedToday: number; isCharging: boolean; wifiConnected: boolean }
  | { type: 'PROXY_RESPONSE'; requestId: string; status: number; headers: Record<string, string>; body: string; bytesUsed: number }
  | { type: 'PROXY_ERROR';    requestId: string; error: string }
  | { type: 'TASK_RESPONSE';  taskId: string; answer: string }
  | { type: 'PAUSE';          reason: 'battery' | 'data_cap' | 'wifi_lost' | 'user' }
  | { type: 'RESUME' };

// ─── Pricing ──────────────────────────────────────────────────────────────────

export const PRICING_USD_PER_GB = {
  starter:    4.0,
  growth:     3.0,
  enterprise: 2.0,
} as const;

export const LABELING_PRICING_USD_PER_TASK = {
  image_label:  0.10,
  text_classify: 0.05,
  sentiment:    0.05,
  ocr_verify:   0.08,
} as const;

export const LABELING_PAYOUT_USD_PER_TASK = {
  image_label:  0.05,
  text_classify: 0.025,
  sentiment:    0.025,
  ocr_verify:   0.04,
} as const;

export const REVENUE_SPLIT = {
  nodeOperator: 0.60,  // 60% to phone nodes (distributed as USDC)
  protocol:     0.30,  // 30% to NodeAura treasury multisig
  ecosystem:    0.10,  // 10% to peaq ecosystem fund
} as const;

export const TRUST_SCORE = {
  initial:              50,
  perSuccessfulRequest: 1,
  perFlaggedRequest:    -10,
  perConfirmedFraud:    -50,
  minimumToRoute:       30,
  premiumThreshold:     80,   // 1.2x payout multiplier
  multiplierPremium:    1.2,
} as const;

export const EPOCH_DURATION_DAYS     = 7;
export const MIN_WITHDRAWAL_USDC     = '1000000';  // 1 USDC (6 decimals)
export const REFERRAL_BONUS_PERCENT  = 10;

// USDC has 6 decimals — helper constants
export const USDC_DECIMALS = 6;
export const USDC_UNIT     = 1_000_000; // 1 USDC in smallest unit
