// src/uiautomator/ui-tree-parser.ts — Parse UIAutomator XML dump into structured JSON
import { XMLParser } from 'fast-xml-parser';
import { adbShell, adbExec } from '../adb/adb-executor.js';
import { deviceManager } from '../adb/device-manager.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui-tree-parser');

export interface UIElement {
  index: number;
  text: string;
  resourceId: string;
  className: string;
  packageName: string;
  contentDesc: string;
  checkable: boolean;
  checked: boolean;
  clickable: boolean;
  enabled: boolean;
  focusable: boolean;
  focused: boolean;
  scrollable: boolean;
  longClickable: boolean;
  password: boolean;
  selected: boolean;
  bounds: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    centerX: number;
    centerY: number;
    width: number;
    height: number;
  };
  children: UIElement[];
}

/**
 * Parse bounds string "[left,top][right,bottom]" into structured object.
 */
function parseBounds(boundsStr: string): UIElement['bounds'] {
  const match = boundsStr.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
  if (!match) {
    return { left: 0, top: 0, right: 0, bottom: 0, centerX: 0, centerY: 0, width: 0, height: 0 };
  }

  const left = parseInt(match[1], 10);
  const top = parseInt(match[2], 10);
  const right = parseInt(match[3], 10);
  const bottom = parseInt(match[4], 10);

  return {
    left,
    top,
    right,
    bottom,
    centerX: Math.round((left + right) / 2),
    centerY: Math.round((top + bottom) / 2),
    width: right - left,
    height: bottom - top,
  };
}

/**
 * Convert a parsed XML node into a UIElement.
 */
function parseNode(node: Record<string, unknown>): UIElement {
  const attrs = (node as Record<string, unknown>) || {};

  const element: UIElement = {
    index: parseInt(String(attrs['@_index'] ?? '0'), 10),
    text: String(attrs['@_text'] ?? ''),
    resourceId: String(attrs['@_resource-id'] ?? ''),
    className: String(attrs['@_class'] ?? ''),
    packageName: String(attrs['@_package'] ?? ''),
    contentDesc: String(attrs['@_content-desc'] ?? ''),
    checkable: attrs['@_checkable'] === 'true',
    checked: attrs['@_checked'] === 'true',
    clickable: attrs['@_clickable'] === 'true',
    enabled: attrs['@_enabled'] === 'true',
    focusable: attrs['@_focusable'] === 'true',
    focused: attrs['@_focused'] === 'true',
    scrollable: attrs['@_scrollable'] === 'true',
    longClickable: attrs['@_long-clickable'] === 'true',
    password: attrs['@_password'] === 'true',
    selected: attrs['@_selected'] === 'true',
    bounds: parseBounds(String(attrs['@_bounds'] ?? '')),
    children: [],
  };

  // Parse child nodes
  const childNode = (node as Record<string, unknown>)['node'];
  if (childNode) {
    if (Array.isArray(childNode)) {
      element.children = childNode.map(child => parseNode(child as Record<string, unknown>));
    } else {
      element.children = [parseNode(childNode as Record<string, unknown>)];
    }
  }

  return element;
}

/**
 * Dump and parse the current UI tree from the device.
 */
export async function getUITree(deviceId?: string): Promise<UIElement> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  // Dump UI hierarchy to device file
  await adbShell(['uiautomator', 'dump', '/sdcard/window_dump.xml'], resolved, 15000);

  // Read the XML content
  const catResult = await adbShell(['cat', '/sdcard/window_dump.xml'], resolved);
  const xmlContent = catResult.stdout;

  if (!xmlContent || xmlContent.includes('ERROR') || !xmlContent.includes('<hierarchy')) {
    throw new Error(`UIAutomator dump failed or returned empty content: ${xmlContent.substring(0, 200)}`);
  }

  // Parse XML
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    isArray: (name) => name === 'node',
  });

  const parsed = parser.parse(xmlContent);
  const hierarchy = parsed?.hierarchy;

  if (!hierarchy) {
    throw new Error('Failed to parse UI hierarchy XML');
  }

  // The root hierarchy node wraps all content
  const rootElement = parseNode(hierarchy);
  rootElement.className = 'hierarchy';

  // Clean up temp file
  adbShell(['rm', '-f', '/sdcard/window_dump.xml'], resolved).catch(() => {});

  log.info('UI tree captured', { deviceId: resolved });
  return rootElement;
}

/**
 * Flatten the UI tree into a list of elements for easy searching.
 */
export function flattenTree(element: UIElement): UIElement[] {
  const result: UIElement[] = [element];
  for (const child of element.children) {
    result.push(...flattenTree(child));
  }
  return result;
}

/**
 * Get a simplified summary of the UI tree (for AI consumption).
 */
export function summarizeTree(element: UIElement, depth: number = 0, maxDepth: number = 10): string {
  if (depth > maxDepth) return '';

  const indent = '  '.repeat(depth);
  const parts: string[] = [];

  // Only include elements with meaningful content
  const hasContent = element.text || element.contentDesc || element.resourceId;
  const isInteractive = element.clickable || element.focusable || element.scrollable;

  if (hasContent || isInteractive || depth === 0) {
    const attrs: string[] = [];
    if (element.text) attrs.push(`text="${element.text}"`);
    if (element.contentDesc) attrs.push(`desc="${element.contentDesc}"`);
    if (element.resourceId) attrs.push(`id="${element.resourceId}"`);
    if (element.clickable) attrs.push('clickable');
    if (element.scrollable) attrs.push('scrollable');
    if (element.checked) attrs.push('checked');
    if (element.selected) attrs.push('selected');

    const className = element.className.split('.').pop() || element.className;
    parts.push(`${indent}<${className} ${attrs.join(' ')} bounds=[${element.bounds.left},${element.bounds.top}][${element.bounds.right},${element.bounds.bottom}]>`);
  }

  for (const child of element.children) {
    const childStr = summarizeTree(child, depth + 1, maxDepth);
    if (childStr) parts.push(childStr);
  }

  return parts.join('\n');
}
