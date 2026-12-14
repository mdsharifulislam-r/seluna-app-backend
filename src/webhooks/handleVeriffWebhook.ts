import crypto from 'crypto';
import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import config from '../config';
import { VerificationService } from '../app/modules/verification/verification.service';
import { errorLogger } from '../shared/logger';

const safeEqualHex = (a: string, b: string) => {
  const ab = Buffer.from(a.toLowerCase(), 'utf8');
  const bb = Buffer.from(b.toLowerCase(), 'utf8');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
};

/**
 * POST /api/v1/veriff/webhook (raw body), set as the "Webhook decisions URL"
 * in the Veriff portal (HTTPS, no custom port). Veriff signs the raw body with
 * HMAC-SHA256 (hex) using the integration's master shared secret and sends it
 * in x-hmac-signature. It expects a 200 within 5s and retries non-200s for up
 * to a week (at-least-once, unordered).
 */
export const handleVeriffWebhook = async (req: Request, res: Response) => {
  const secret = config.veriff.shared_secret;
  if (!secret) {
    errorLogger.error('veriff-webhook: VERIFF_SHARED_SECRET not configured');
    return res.status(StatusCodes.SERVICE_UNAVAILABLE).json({ error: 'not configured' });
  }

  const rawBuffer: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const rawBody = rawBuffer.toString('utf8');
  const signature = String(
    req.headers['x-hmac-signature'] || req.headers['vrf-hmac-signature'] || ''
  );
  const computed = crypto.createHmac('sha256', secret).update(rawBuffer).digest('hex');
  if (!signature || !safeEqualHex(computed, signature)) {
    errorLogger.error('veriff-webhook: invalid signature');
    return res.status(StatusCodes.UNAUTHORIZED).json({ error: 'invalid signature' });
  }

  // x-auth-client carries the integration's API key
  const authClient = String(req.headers['x-auth-client'] || req.headers['vrf-auth-client'] || '');
  if (config.veriff.api_key && authClient && authClient !== config.veriff.api_key) {
    errorLogger.error('veriff-webhook: x-auth-client does not match VERIFF_API_KEY');
    return res.status(StatusCodes.UNAUTHORIZED).json({ error: 'invalid client' });
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return res.status(StatusCodes.OK).json({ ok: true });
  }

  try {
    const result = await VerificationService.applyDecision(event);
    return res.status(StatusCodes.OK).json({ ok: true, ...result });
  } catch (error) {
    errorLogger.error('veriff-webhook error', error);
    // 500 so Veriff retries
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ error: 'processing failed' });
  }
};
