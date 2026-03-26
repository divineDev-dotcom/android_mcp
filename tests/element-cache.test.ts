// tests/element-cache.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ElementCache } from '../src/uiautomator/element-cache.js';
import type { FoundElement } from '../src/uiautomator/element-finder.js';

describe('ElementCache', () => {
  let cache: ElementCache;

  const mockElement: FoundElement = {
    text: 'Test',
    resourceId: 'com.app:id/btn',
    className: 'android.widget.Button',
    contentDesc: '',
    bounds: { left: 0, top: 0, right: 100, bottom: 50, centerX: 50, centerY: 25, width: 100, height: 50 },
    clickable: true,
    enabled: true,
    scrollable: false,
  };

  beforeEach(() => {
    cache = new ElementCache(10, 5000); // 10 entries, 5s TTL
  });

  it('should store and retrieve elements', () => {
    cache.set({ text: 'Test' }, [mockElement], 'hash1');
    const result = cache.get({ text: 'Test' }, 'hash1');
    expect(result).not.toBeNull();
    expect(result![0].text).toBe('Test');
  });

  it('should return null for unknown selectors', () => {
    const result = cache.get({ text: 'Unknown' }, 'hash1');
    expect(result).toBeNull();
  });

  it('should invalidate on screen hash change', () => {
    cache.set({ text: 'Test' }, [mockElement], 'hash1');
    const result = cache.get({ text: 'Test' }, 'hash2'); // Different hash
    expect(result).toBeNull();
  });

  it('should invalidate all entries on invalidate()', () => {
    cache.set({ text: 'Test1' }, [mockElement], 'hash1');
    cache.set({ text: 'Test2' }, [mockElement], 'hash1');
    cache.invalidate();
    expect(cache.get({ text: 'Test1' }, 'hash1')).toBeNull();
    expect(cache.get({ text: 'Test2' }, 'hash1')).toBeNull();
  });

  it('should evict oldest entry when at capacity', () => {
    const smallCache = new ElementCache(2, 5000);
    smallCache.set({ text: 'First' }, [mockElement], 'hash1');
    smallCache.set({ text: 'Second' }, [mockElement], 'hash1');
    smallCache.set({ text: 'Third' }, [mockElement], 'hash1'); // Should evict 'First'

    expect(smallCache.get({ text: 'First' }, 'hash1')).toBeNull();
    expect(smallCache.get({ text: 'Second' }, 'hash1')).not.toBeNull();
    expect(smallCache.get({ text: 'Third' }, 'hash1')).not.toBeNull();
  });

  it('should report correct stats', () => {
    cache.set({ text: 'Test' }, [mockElement], 'hash1');
    const stats = cache.stats();
    expect(stats.size).toBe(1);
    expect(stats.maxSize).toBe(10);
  });
});
