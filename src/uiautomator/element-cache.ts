// src/uiautomator/element-cache.ts — LRU element cache for faster repeated lookups
import { createLogger } from '../utils/logger.js';
import type { FoundElement, ElementSelector } from './element-finder.js';

const log = createLogger('element-cache');

interface CacheEntry {
  elements: FoundElement[];
  timestamp: number;
  screenHash: string;
}

export class ElementCache {
  private cache: Map<string, CacheEntry> = new Map();
  private maxSize: number;
  private ttlMs: number;

  constructor(maxSize: number = 100, ttlMs: number = 5000) {
    this.maxSize = maxSize;
    this.ttlMs = ttlMs;
  }

  /**
   * Generate a cache key from a selector.
   */
  private selectorKey(selector: ElementSelector): string {
    return JSON.stringify(selector, Object.keys(selector).sort());
  }

  /**
   * Get cached elements for a selector.
   */
  get(selector: ElementSelector, screenHash: string): FoundElement[] | null {
    const key = this.selectorKey(selector);
    const entry = this.cache.get(key);

    if (!entry) return null;

    // Check if the entry is still valid
    if (entry.screenHash !== screenHash || Date.now() - entry.timestamp > this.ttlMs) {
      this.cache.delete(key);
      return null;
    }

    log.debug('Cache hit', { selector });
    return entry.elements;
  }

  /**
   * Store elements in cache.
   */
  set(selector: ElementSelector, elements: FoundElement[], screenHash: string): void {
    const key = this.selectorKey(selector);

    // Evict oldest entry if at capacity
    if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        this.cache.delete(oldestKey);
      }
    }

    this.cache.set(key, {
      elements,
      timestamp: Date.now(),
      screenHash,
    });
  }

  /**
   * Invalidate all cached entries (e.g. after a screen change).
   */
  invalidate(): void {
    this.cache.clear();
    log.debug('Cache invalidated');
  }

  /**
   * Get cache statistics.
   */
  stats(): { size: number; maxSize: number; ttlMs: number } {
    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      ttlMs: this.ttlMs,
    };
  }
}

// Singleton per-device caches
const deviceCaches: Map<string, ElementCache> = new Map();

export function getDeviceCache(deviceId: string): ElementCache {
  let cache = deviceCaches.get(deviceId);
  if (!cache) {
    cache = new ElementCache();
    deviceCaches.set(deviceId, cache);
  }
  return cache;
}

export function invalidateDeviceCache(deviceId: string): void {
  const cache = deviceCaches.get(deviceId);
  if (cache) cache.invalidate();
}
