// src/security/rate-limiter.ts — Token-bucket rate limiter per device
import { RateLimitError } from '../utils/errors.js';
import { getConfig } from '../utils/config.js';

interface Bucket {
  tokens: number;
  lastRefill: number;
}

export class RateLimiter {
  private buckets: Map<string, Bucket> = new Map();
  private maxTokens: number;
  private refillRatePerMs: number;

  constructor(maxActionsPerMinute?: number) {
    const config = getConfig();
    this.maxTokens = maxActionsPerMinute ?? config.maxActionsPerMinute;
    this.refillRatePerMs = this.maxTokens / 60000; // tokens per millisecond
  }

  /**
   * Check if an action is allowed for the given device. Throws RateLimitError if not.
   */
  consume(deviceId: string): void {
    const now = Date.now();
    let bucket = this.buckets.get(deviceId);

    if (!bucket) {
      bucket = { tokens: this.maxTokens, lastRefill: now };
      this.buckets.set(deviceId, bucket);
    }

    // Refill tokens based on elapsed time
    const elapsed = now - bucket.lastRefill;
    bucket.tokens = Math.min(
      this.maxTokens,
      bucket.tokens + elapsed * this.refillRatePerMs
    );
    bucket.lastRefill = now;

    if (bucket.tokens < 1) {
      throw new RateLimitError(deviceId);
    }

    bucket.tokens -= 1;
  }

  /**
   * Get remaining tokens for a device.
   */
  getRemaining(deviceId: string): number {
    const bucket = this.buckets.get(deviceId);
    if (!bucket) return this.maxTokens;

    const elapsed = Date.now() - bucket.lastRefill;
    return Math.min(
      this.maxTokens,
      bucket.tokens + elapsed * this.refillRatePerMs
    );
  }

  /**
   * Reset all rate limit state.
   */
  reset(): void {
    this.buckets.clear();
  }
}

// Singleton
export const rateLimiter = new RateLimiter();
