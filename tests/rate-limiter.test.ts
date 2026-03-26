// tests/rate-limiter.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { RateLimiter } from '../src/security/rate-limiter.js';

describe('RateLimiter', () => {
  let limiter: RateLimiter;

  beforeEach(() => {
    limiter = new RateLimiter(10); // 10 actions per minute
  });

  it('should allow actions within the rate limit', () => {
    expect(() => limiter.consume('device1')).not.toThrow();
    expect(() => limiter.consume('device1')).not.toThrow();
    expect(() => limiter.consume('device1')).not.toThrow();
  });

  it('should block actions when rate limit is exceeded', () => {
    // Consume all tokens
    for (let i = 0; i < 10; i++) {
      limiter.consume('device1');
    }

    expect(() => limiter.consume('device1')).toThrow('Rate limit exceeded');
  });

  it('should track devices independently', () => {
    for (let i = 0; i < 10; i++) {
      limiter.consume('device1');
    }

    // device2 should still have tokens
    expect(() => limiter.consume('device2')).not.toThrow();
  });

  it('should report remaining tokens', () => {
    limiter.consume('device1');
    const remaining = limiter.getRemaining('device1');
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(10);
  });

  it('should reset all state', () => {
    for (let i = 0; i < 10; i++) {
      limiter.consume('device1');
    }

    limiter.reset();
    expect(() => limiter.consume('device1')).not.toThrow();
  });
});
