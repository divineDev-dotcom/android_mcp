// src/accessibility/accessibility-bridge.ts — Accessibility node tree via dumpsys
import { adbShell } from '../adb/adb-executor.js';
import { deviceManager } from '../adb/device-manager.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('accessibility-bridge');

export interface AccessibilityNode {
  text: string;
  contentDescription: string;
  className: string;
  viewId: string;
  bounds: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    centerX: number;
    centerY: number;
  };
  isClickable: boolean;
  isEnabled: boolean;
  isVisibleToUser: boolean;
  actions: string[];
  children: AccessibilityNode[];
}

/**
 * Get the accessibility node tree.
 * This is a fallback when UIAutomator dump fails.
 */
export async function getAccessibilityTree(deviceId?: string): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  // Use dumpsys to get accessibility info
  const result = await adbShell(
    ['dumpsys', 'accessibility'],
    resolved,
    15000
  );

  log.info('Accessibility tree captured', { deviceId: resolved });
  return result.stdout;
}

/**
 * Get the window content via accessibility services.
 * Uses content:// provider to query the accessibility node tree.
 */
export async function getAccessibilityNodes(deviceId?: string): Promise<AccessibilityNode[]> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  // Dump the current window hierarchy via accessibility
  const result = await adbShell(
    ['dumpsys', 'window', 'windows'],
    resolved,
    15000
  );

  const nodes: AccessibilityNode[] = [];
  const lines = result.stdout.split('\n');

  // Parse window hierarchy for basic node info
  for (const line of lines) {
    // Look for window entries
    const windowMatch = line.match(/Window\s+#\d+\s+Window\{[0-9a-f]+\s+\S+\s+(\S+)\}/);
    if (windowMatch) {
      nodes.push({
        text: '',
        contentDescription: windowMatch[1],
        className: 'Window',
        viewId: '',
        bounds: { left: 0, top: 0, right: 0, bottom: 0, centerX: 0, centerY: 0 },
        isClickable: false,
        isEnabled: true,
        isVisibleToUser: true,
        actions: [],
        children: [],
      });
    }
  }

  log.info('Accessibility nodes captured', { deviceId: resolved, nodeCount: nodes.length });
  return nodes;
}

/**
 * Check if accessibility services are enabled.
 */
export async function isAccessibilityEnabled(deviceId?: string): Promise<boolean> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  const result = await adbShell(
    ['settings', 'get', 'secure', 'enabled_accessibility_services'],
    resolved
  );

  const value = result.stdout.trim();
  return value !== '' && value !== 'null';
}

/**
 * Get list of active accessibility services.
 */
export async function getActiveAccessibilityServices(deviceId?: string): Promise<string[]> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  const result = await adbShell(
    ['settings', 'get', 'secure', 'enabled_accessibility_services'],
    resolved
  );

  const value = result.stdout.trim();
  if (!value || value === 'null') return [];

  return value.split(':').filter(s => s.trim());
}
