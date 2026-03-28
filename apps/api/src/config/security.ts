import helmet from 'helmet';
import cors, { CorsOptions } from 'cors';
import express from 'express';

// ============================================================================
// CORS CONFIGURATION
// ============================================================================

const ALLOWED_ORIGINS = [
  'https://nodeaura.io',
  'https://www.nodeaura.io',
  'https://dashboard.nodeaura.io',
  'https://api.nodeaura.io',
  'http://localhost:3000', // Local development
  'http://localhost:3001', // Local gateway
  'http://localhost:3002', // Local API
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  'http://127.0.0.1:3002',
];

// Allow additional origins from environment
if (process.env.ADDITIONAL_CORS_ORIGINS) {
  ALLOWED_ORIGINS.push(...process.env.ADDITIONAL_CORS_ORIGINS.split(','));
}

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) {
      callback(null, true);
      return;
    }

    if (ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS policy: origin ${origin} not allowed`));
    }
  },
  credentials: true, // Allow cookies/auth headers
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-API-Key',
    'X-Admin-Key',
    'X-Requested-With',
  ],
  maxAge: 3600, // Cache preflight for 1 hour
  optionsSuccessStatus: 200,
};

export const setupCORS = (app: express.Application) => {
  app.use(cors(corsOptions));
};

// ============================================================================
// HELMET SECURITY HEADERS
// ============================================================================

export const securityHeaders = helmet({
  // Prevent MIME type sniffing
  noSniff: true,

  // XSS protection
  xssFilter: true,

  // Clickjacking protection
  frameguard: {
    action: 'deny',
  },

  // Referrer policy
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin',
  },

  // Content Security Policy
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: [
        "'self'",
        'https://api.nodeaura.io',
        'https://gateway.nodeaura.io',
        'wss://gateway.nodeaura.io',
        'https://stripe.com',
        'https://api.stripe.com',
        'https://commerce.coinbase.com',
      ],
      fontSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      childSrc: ["'none'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: [],
    },
    useDefaults: false,
  },

  // Disable X-Powered-By header
  hidePoweredBy: true,

  // HSTS (Strict-Transport-Security)
  // Force HTTPS on all subdomains for 1 year
  hsts: {
    maxAge: 31536000, // 1 year in seconds
    includeSubDomains: true,
    preload: true,
  },
});

export const setupSecurityHeaders = (app: express.Application) => {
  app.use(securityHeaders);

  // Additional custom headers
  app.use((req, res, next) => {
    // Disable caching for sensitive data
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    // Additional security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    // Remove sensitive headers
    res.removeHeader('X-Powered-By');
    res.removeHeader('Server');

    next();
  });
};

// ============================================================================
// BODY SIZE LIMITS
// ============================================================================

export const bodyLimitConfig = {
  json: '10mb',
  text: '10mb',
  raw: '100kb', // For webhook payloads
  urlencoded: '10mb',
};

export const setupBodyLimits = (app: express.Application) => {
  app.use(express.json({ limit: bodyLimitConfig.json }));
  app.use(express.text({ limit: bodyLimitConfig.text }));
  app.use(express.urlencoded({ limit: bodyLimitConfig.urlencoded, extended: true }));
};

// ============================================================================
// SECURITY CONSTANTS
// ============================================================================

export const SECURITY_CONFIG = {
  // Rate limiting
  RATE_LIMITS: {
    global: {
      windowMs: 1 * 60 * 1000, // 1 minute
      max: 100, // requests
    },
    sensitive: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 10, // requests
    },
    apiKey: {
      windowMs: 1 * 60 * 1000, // 1 minute
      max: 50, // per API key
    },
    public: {
      windowMs: 1 * 60 * 1000, // 1 minute
      max: 200, // requests
    },
  },

  // CSRF
  CSRF_ENABLED: true,

  // Session
  SESSION_TIMEOUT: 30 * 60 * 1000, // 30 minutes
  SESSION_REGENERATE_INTERVAL: 60 * 60 * 1000, // 1 hour

  // Password
  MIN_PASSWORD_LENGTH: 12,
  PASSWORD_REQUIRE_UPPERCASE: true,
  PASSWORD_REQUIRE_NUMBERS: true,
  PASSWORD_REQUIRE_SPECIAL: true,

  // Token expiry
  ACCESS_TOKEN_EXPIRY: 15 * 60 * 1000, // 15 minutes
  REFRESH_TOKEN_EXPIRY: 7 * 24 * 60 * 60 * 1000, // 7 days

  // HTTPS enforcement
  FORCE_HTTPS: process.env.NODE_ENV === 'production',

  // Certificate pinning
  PIN_CERTIFICATES: process.env.NODE_ENV === 'production',
};

// ============================================================================
// CONTENT SECURITY POLICY REPORT
// ============================================================================

export const CSP_REPORT_CONFIG = {
  enabled: process.env.NODE_ENV === 'production',
  reportUri: process.env.CSP_REPORT_URI || 'https://api.nodeaura.io/csp-report',
  reportOnly: process.env.CSP_REPORT_ONLY === 'true',
};

// ============================================================================
// VALIDATION MIDDLEWARE
// ============================================================================

/**
 * Ensure HTTPS in production
 */
export const enforceHTTPS = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  if (SECURITY_CONFIG.FORCE_HTTPS && req.protocol !== 'https') {
    return res.redirect(301, `https://${req.get('host')}${req.url}`);
  }
  next();
};

/**
 * Validate Host header to prevent HTTP Host header attacks
 */
export const validateHostHeader = (allowedHosts: string[]) => {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const host = req.get('host');

    if (!host || !allowedHosts.some((allowed) => host === allowed || host.endsWith(allowed))) {
      return res.status(400).json({ error: 'Invalid host' });
    }

    next();
  };
};

/**
 * Sanitize user input to prevent XSS
 */
export const sanitizeInput = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  const sanitize = (obj: any): any => {
    if (typeof obj === 'string') {
      return obj
        .replace(/[<>]/g, '') // Remove angle brackets
        .trim();
    } else if (obj && typeof obj === 'object') {
      for (const key in obj) {
        obj[key] = sanitize(obj[key]);
      }
    }
    return obj;
  };

  req.body = sanitize(req.body);
  req.query = sanitize(req.query);
  req.params = sanitize(req.params);

  next();
};

// ============================================================================
// SETUP ALL SECURITY
// ============================================================================

export const setupSecurityMiddleware = (app: express.Application) => {
  // 1. Enforce HTTPS in production
  app.use(enforceHTTPS);

  // 2. Body size limits
  setupBodyLimits(app);

  // 3. Security headers
  setupSecurityHeaders(app);

  // 4. CORS
  setupCORS(app);

  // 5. Sanitize input
  app.use(sanitizeInput);

  // 6. Validate Host header
  const allowedHosts = [
    'nodeaura.io',
    'www.nodeaura.io',
    'api.nodeaura.io',
    'dashboard.nodeaura.io',
    'localhost:3000',
    'localhost:3001',
    'localhost:3002',
    '127.0.0.1:3000',
    '127.0.0.1:3001',
    '127.0.0.1:3002',
  ];
  app.use(validateHostHeader(allowedHosts));

};
