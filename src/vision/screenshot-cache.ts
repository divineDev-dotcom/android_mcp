// src/vision/screenshot-cache.ts — Fast screenshot hash cache to minimize redundant screencap calls
import { createLogger } from '../utils/logger.js';
import { captureScreenshotBuffer } from './screenshot.js';
import { computeScreenHash } from './screen-diff.js';

const log = createLogger('screenshot-cache');

interface CachedScreenshot {
  buffer: Buffer;
  hash: string;
  timestamp: number;
}

class ScreenshotCache {
  private cache: Map<string, CachedScreenshot> = new Map();
  private ttlMs: number;
  private hits = 0;
  private misses = 0;

  constructor(ttlMs: number = 1000) {
    this.ttlMs = ttlMs;
  }

  /**
   * Get the current screen hash, using cache if fresh enough.
   */
  async getHash(deviceId: string): Promise<string> {
    const cached = this.cache.get(deviceId);
    const now = Date.now();

    if (cached && (now - cached.timestamp) < this.ttlMs) {
      this.hits++;
      return cached.hash;
    }

    this.misses++;
    const buffer = await captureScreenshotBuffer(deviceId);
    const hash = computeScreenHash(buffer);

    this.cache.set(deviceId, { buffer, hash, timestamp: now });
    return hash;
  }

  /**
   * Get the cached buffer (may be stale — caller should check).
   */
  getCachedBuffer(deviceId: string): Buffer | null {
    const cached = this.cache.get(deviceId);
    if (!cached) return null;
    if ((Date.now() - cached.timestamp) > this.ttlMs) return null;
    return cached.buffer;
  }

  /**
   * Force refresh the cache for a device.
   */
  async refresh(deviceId: string): Promise<string> {
    const buffer = await captureScreenshotBuffer(deviceId);
    const hash = computeScreenHash(buffer);
    this.cache.set(deviceId, { buffer, hash, timestamp: Date.now() });
    return hash;
  }

  /**
   * Invalidate cache for a device (after a mutating action).
   */
  invalidate(deviceId: string): void {
    this.cache.delete(deviceId);
  }

  /**
   * Invalidate all caches.
   */
  invalidateAll(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics.
   */
  stats(): { hits: number; misses: number; hitRate: string; cachedDevices: number } {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? `${Math.round((this.hits / total) * 100)}%` : 'N/A',
      cachedDevices: this.cache.size,
    };
  }
}

// Singleton
const screenshotCache = new ScreenshotCache();

/**
 * Get the current screen hash quickly (uses cache).
 */
export async function getScreenHashFast(deviceId: string): Promise<string> {
  return screenshotCache.getHash(deviceId);
}

/**
 * Invalidate screenshot cache (call after mutating actions).
 */
export function invalidateScreenshotCache(deviceId: string): void {
  screenshotCache.invalidate(deviceId);
}

/**
 * Get screenshot cache statistics.
 */
export function getScreenshotCacheStats() {
  return screenshotCache.stats();
}

export { screenshotCache };
