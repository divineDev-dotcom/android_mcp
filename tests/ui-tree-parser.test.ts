// tests/ui-tree-parser.test.ts
import { describe, it, expect, vi } from 'vitest';

// Mock ADB calls
vi.mock('../src/adb/adb-executor.js', () => ({
  adbShell: vi.fn(),
  adbExec: vi.fn(),
}));
vi.mock('../src/adb/device-manager.js', () => ({
  deviceManager: {
    resolveDeviceId: vi.fn().mockResolvedValue('emulator-5554'),
    getScreenSize: vi.fn().mockResolvedValue({ width: 1080, height: 1920 }),
    checkRateLimit: vi.fn(),
    touchSession: vi.fn(),
  },
}));

describe('UI Tree Parser', () => {
  describe('flattenTree and summarizeTree', () => {
    it('should flatten a tree into a list of elements', async () => {
      const { flattenTree, summarizeTree } = await import('../src/uiautomator/ui-tree-parser.js');

      const tree = {
        index: 0,
        text: '',
        resourceId: '',
        className: 'hierarchy',
        packageName: '',
        contentDesc: '',
        checkable: false,
        checked: false,
        clickable: false,
        enabled: true,
        focusable: false,
        focused: false,
        scrollable: false,
        longClickable: false,
        password: false,
        selected: false,
        bounds: { left: 0, top: 0, right: 1080, bottom: 1920, centerX: 540, centerY: 960, width: 1080, height: 1920 },
        children: [
          {
            index: 0,
            text: 'Hello',
            resourceId: 'com.app:id/text1',
            className: 'android.widget.TextView',
            packageName: 'com.app',
            contentDesc: '',
            checkable: false,
            checked: false,
            clickable: true,
            enabled: true,
            focusable: false,
            focused: false,
            scrollable: false,
            longClickable: false,
            password: false,
            selected: false,
            bounds: { left: 0, top: 0, right: 540, bottom: 100, centerX: 270, centerY: 50, width: 540, height: 100 },
            children: [],
          },
          {
            index: 1,
            text: 'World',
            resourceId: 'com.app:id/text2',
            className: 'android.widget.Button',
            packageName: 'com.app',
            contentDesc: 'Click me',
            checkable: false,
            checked: false,
            clickable: true,
            enabled: true,
            focusable: true,
            focused: false,
            scrollable: false,
            longClickable: false,
            password: false,
            selected: false,
            bounds: { left: 0, top: 100, right: 1080, bottom: 200, centerX: 540, centerY: 150, width: 1080, height: 100 },
            children: [],
          },
        ],
      };

      const flat = flattenTree(tree);
      expect(flat).toHaveLength(3); // root + 2 children

      const summary = summarizeTree(tree);
      expect(summary).toContain('Hello');
      expect(summary).toContain('World');
      expect(summary).toContain('clickable');
    });
  });
});
