import { getDb } from './db.js';

const COLLECTION = 'rate_limits';

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

async function consumeRateLimit({ key, limit, windowMs }) {
  const db = await getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowMs);

  const result = await db.collection(COLLECTION).findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          count: { $cond: [{ $gt: ['$expiresAt', now] }, { $add: ['$count', 1] }, 1] },
          expiresAt: { $cond: [{ $gt: ['$expiresAt', now] }, '$expiresAt', expiresAt] },
        },
      },
    ],
    { upsert: true, returnDocument: 'after' },
  );

  const count = result?.count ?? 1;
  if (count > limit) {
    const blockedUntil = result?.expiresAt ?? expiresAt;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((blockedUntil.getTime() - now.getTime()) / 1000),
    );
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, remaining: limit - count };
}

export async function enforceRateLimits(res, rules) {
  for (const rule of rules) {
    const result = await consumeRateLimit(rule);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({ error: 'Demasiados intentos. Inténtalo de nuevo más tarde.' });
      return false;
    }
  }
  return true;
}
