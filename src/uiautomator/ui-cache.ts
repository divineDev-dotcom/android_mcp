// src/uiautomator/ui-cache.ts — Full UI tree cache to minimize ADB calls
import { createLogger } from '../utils/logger.js';
import { getUITree, type UIElement } from './ui-tree-parser.js';

const log = createLogger('ui-cache');

interface CachedTree {
  tree: UIElement;
  timestamp: number;
  deviceId: string;
}

class UITreeCache {
  private cache: Map<string, CachedTree> = new Map();
  private ttlMs: number;
  private hits = 0;
  private misses = 0;

  constructor(ttlMs: number = 2000) {
    this.ttlMs = ttlMs;
  }

  /**
   * Get the UI tree, using cache if fresh enough.
   */
  async getTree(deviceId: string): Promise<UIElement> {
    const cached = this.cache.get(deviceId);
    const now = Date.now();

    if (cached && (now - cached.timestamp) < this.ttlMs) {
      this.hits++;
      log.debug('UI tree cache hit', { deviceId, ageMs: now - cached.timestamp });
      return cached.tree;
    }

    this.misses++;
    log.debug('UI tree cache miss — fetching fresh', { deviceId });

    const tree = await getUITree(deviceId);
    this.cache.set(deviceId, { tree, timestamp: now, deviceId });
    return tree;
  }

  /**
   * Invalidate cache for a device (call after any mutating action).
   */
  invalidate(deviceId: string): void {
    this.cache.delete(deviceId);
    log.debug('UI tree cache invalidated', { deviceId });
  }

  /**
   * Invalidate all device caches.
   */
  invalidateAll(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics.
   */
  stats(): { hits: number; misses: number; hitRate: string; cachedDevices: number; ttlMs: number } {
    const total = this.hits + this.misses;
    return {
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? `${Math.round((this.hits / total) * 100)}%` : 'N/A',
      cachedDevices: this.cache.size,
      ttlMs: this.ttlMs,
    };
  }
}

// Singleton
export const uiTreeCache = new UITreeCache();

/**
 * Get the UI tree with caching. Prefer this over direct getUITree() calls.
 */
export async function getUITreeCached(deviceId: string): Promise<UIElement> {
  return uiTreeCache.getTree(deviceId);
}

/**
 * Invalidate the UI tree cache for a device.
 */
export function invalidateUITreeCache(deviceId: string): void {
  uiTreeCache.invalidate(deviceId);
}
