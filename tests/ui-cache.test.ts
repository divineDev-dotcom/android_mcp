// tests/ui-cache.test.ts — Unit tests for UI tree caching
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the ui-tree-parser module
vi.mock('../src/uiautomator/ui-tree-parser.js', () => ({
  getUITree: vi.fn().mockResolvedValue({
    className: 'android.widget.FrameLayout',
    text: '',
    resourceId: '',
    contentDesc: '',
    packageName: 'com.test',
    bounds: { left: 0, top: 0, right: 1080, bottom: 1920, centerX: 540, centerY: 960 },
    clickable: false,
    enabled: true,
    scrollable: false,
    children: [],
  }),
}));

import { uiTreeCache, getUITreeCached, invalidateUITreeCache } from '../src/uiautomator/ui-cache.js';
import { getUITree } from '../src/uiautomator/ui-tree-parser.js';

describe('UI Tree Cache', () => {
  beforeEach(() => {
    uiTreeCache.invalidateAll();
    vi.clearAllMocks();
  });

  it('should fetch tree on first call (cache miss)', async () => {
    const tree = await getUITreeCached('device1');
    expect(tree).toBeDefined();
    expect(tree.className).toBe('android.widget.FrameLayout');
    expect(getUITree).toHaveBeenCalledOnce();
  });

  it('should return cached tree on second call (cache hit)', async () => {
    await getUITreeCached('device1');
    await getUITreeCached('device1');
    // Should only have called getUITree once (cached on second call)
    expect(getUITree).toHaveBeenCalledOnce();
  });

  it('should invalidate cache for specific device', async () => {
    await getUITreeCached('device1');
    expect(getUITree).toHaveBeenCalledTimes(1);

    invalidateUITreeCache('device1');

    await getUITreeCached('device1');
    expect(getUITree).toHaveBeenCalledTimes(2);
  });

  it('should maintain separate caches per device', async () => {
    await getUITreeCached('device1');
    await getUITreeCached('device2');
    expect(getUITree).toHaveBeenCalledTimes(2);

    // Cache hit for device1 (no new call)
    await getUITreeCached('device1');
    expect(getUITree).toHaveBeenCalledTimes(2);
  });

  it('should report stats', () => {
    const stats = uiTreeCache.stats();
    expect(stats).toHaveProperty('hits');
    expect(stats).toHaveProperty('misses');
    expect(stats).toHaveProperty('hitRate');
    expect(stats).toHaveProperty('cachedDevices');
    expect(stats).toHaveProperty('ttlMs');
  });
});
