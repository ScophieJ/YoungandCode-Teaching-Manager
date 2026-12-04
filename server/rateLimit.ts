import { HttpAuthError } from './firebaseAuth.ts';

interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

const rateBuckets = new Map<string, RateLimitBucket>();

export interface RateLimitOptions {
  namespace: string;
  key: string;
  windowMs: number;
  maxRequests: number;
  errorMessage?: string;
}

export function assertRateLimit(options: RateLimitOptions): {
  remaining: number;
  resetAtMs: number;
} {
  const now = Date.now();
  const bucketKey = `${options.namespace}:${options.key}`;
  const existing = rateBuckets.get(bucketKey);

  if (!existing || now >= existing.resetAtMs) {
    if (rateBuckets.size > 10000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now >= v.resetAtMs) {
          rateBuckets.delete(k);
        }
      }
      if (rateBuckets.size > 10000) {
        rateBuckets.clear();
      }
    }
    const resetAtMs = now + options.windowMs;
    rateBuckets.set(bucketKey, { count: 1, resetAtMs });
    return {
      remaining: Math.max(0, options.maxRequests - 1),
      resetAtMs,
    };
  }

  if (existing.count >= options.maxRequests) {
    const waitSec = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
    throw new HttpAuthError(
      429,
      options.errorMessage ||
        `Too many requests. Please wait ${waitSec} seconds before trying again.`
    );
  }

  existing.count += 1;
  return {
    remaining: Math.max(0, options.maxRequests - existing.count),
    resetAtMs: existing.resetAtMs,
  };
}

export function getClientAttemptKey(ip: string | undefined, uid?: string): string {
  const cleanIp = String(ip || 'unknown').slice(0, 64);
  return uid ? `${uid}:${cleanIp}` : cleanIp;
}
