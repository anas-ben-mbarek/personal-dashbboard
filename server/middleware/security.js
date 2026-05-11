const crypto = require('node:crypto');
const { fail } = require('./validate');

const LOCAL_ORIGINS = ['http://localhost:5173', 'http://localhost:5174'];
const DEFAULT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_RATE_LIMIT_MAX = 600;

function parseAllowedOrigins(value) {
  const configured = String(value || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return [...new Set([...LOCAL_ORIGINS, ...configured])].sort();
}

function tokenFromRequest(req) {
  const dashboardToken = req.headers['x-dashboard-token'];
  if (typeof dashboardToken === 'string' && dashboardToken.trim()) return dashboardToken.trim();

  const authorization = req.headers.authorization;
  if (typeof authorization === 'string') {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
  }

  return '';
}

function constantTimeEquals(left, right) {
  const leftBuffer = Buffer.from(String(left || ''));
  const rightBuffer = Buffer.from(String(right || ''));
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function createApiTokenMiddleware({ token = process.env.DASHBOARD_API_TOKEN } = {}) {
  const expectedToken = String(token || '').trim();
  return (req, res, next) => {
    if (req.path === '/api/health' || req.path === '/health') return next();
    if (!expectedToken) return next();

    const providedToken = tokenFromRequest(req);
    if (!providedToken) return fail(res, 'API token is required', 401);
    if (!constantTimeEquals(providedToken, expectedToken)) return fail(res, 'API token is invalid', 403);
    return next();
  };
}

function createRateLimiter({
  windowMs = DEFAULT_RATE_LIMIT_WINDOW_MS,
  max = DEFAULT_RATE_LIMIT_MAX
} = {}) {
  const hits = new Map();

  return (req, res, next) => {
    if (req.path === '/api/health' || req.path === '/health') return next();

    const identifier = req.ip || req.socket?.remoteAddress || 'local';
    const now = Date.now();
    const recent = (hits.get(identifier) || []).filter((timestamp) => now - timestamp < windowMs);
    if (recent.length >= max) {
      hits.set(identifier, recent);
      return fail(res, 'Too many requests. Try again later.', 429);
    }

    recent.push(now);
    hits.set(identifier, recent);
    return next();
  };
}

function isLoopbackHost(host) {
  return ['127.0.0.1', 'localhost', '::1'].includes(String(host || '').trim().toLowerCase());
}

function assertSafeServerConfig({ host, token, nodeEnv = process.env.NODE_ENV } = {}) {
  const selectedHost = String(host || '127.0.0.1').trim();
  const selectedToken = String(token || '').trim();
  if (nodeEnv === 'production' && !selectedToken) {
    throw new Error('DASHBOARD_API_TOKEN is required when NODE_ENV=production');
  }
  if (!isLoopbackHost(selectedHost) && !selectedToken) {
    throw new Error('DASHBOARD_API_TOKEN is required when binding outside localhost');
  }
}

module.exports = {
  assertSafeServerConfig,
  createApiTokenMiddleware,
  createRateLimiter,
  parseAllowedOrigins
};
