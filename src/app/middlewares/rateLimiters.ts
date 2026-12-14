import { NextFunction, Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const clientKey = (req: Request) =>
  ipKeyGenerator(req.clientIp || req.ip || req.socket?.remoteAddress || 'unknown');

const jsonLimitHandler = (message: string) => (req: Request, res: Response, _next: NextFunction, options: any) => {
  const retryAfterSeconds = Math.ceil(options.windowMs / 1000);
  res.status(options.statusCode || 429).json({
    success: false,
    code: 'RATE_LIMITED',
    message,
    errorMessages: [{ path: '', message }],
    retryAfterSeconds,
  });
};

/** Global limiter: generous, protects the whole API. */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.GLOBAL_RATE_LIMIT_MAX) || 1000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: clientKey,
  handler: jsonLimitHandler('Too many requests. Please try again later.'),
});

/**
 * Sensitive auth endpoints (login, resend-otp, forget-password):
 * AUTH_RATE_LIMIT_MAX requests per minute per IP (default 5).
 */
export const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => `${clientKey(req)}:${req.baseUrl}${req.path}`,
  handler: jsonLimitHandler('Too many attempts. Please wait a minute and try again.'),
});
