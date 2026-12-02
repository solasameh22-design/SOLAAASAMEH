import type { Request } from 'express';
import { HttpError } from './errors.js';

// Simple in-memory limiter. On Vercel every warm server instance keeps its own counts, so this slows
// down guessing but is not a hard global limit. For a hard limit, use Vercel Firewall rate limiting.
type Entry = { count: number; resetAt: number };
const buckets = new Map<string, Entry>();

export function clientIp(req: Request): string {
  // Vercel sets x-forwarded-for itself; the first value is the real client.
  const xff = req.headers['x-forwarded-for'];
  const first = (Array.isArray(xff) ? xff[0] : xff)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

// Counts one attempt for `key`. Throws 429 when `max` attempts happened inside `windowMs`.
export function hit(key: string, max: number, windowMs: number, now = Date.now()): void {
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  let e = buckets.get(key);
  if (!e || e.resetAt <= now) {
    e = { count: 0, resetAt: now + windowMs };
    buckets.set(key, e);
  }
  e.count += 1;
  if (e.count > max) {
    const minutes = Math.max(1, Math.ceil((e.resetAt - now) / 60000));
    throw new HttpError(429, `Too many attempts. Please wait ${minutes} minute${minutes === 1 ? '' : 's'} and try again.`);
  }
}

export function clear(key: string): void {
  buckets.delete(key);
}
