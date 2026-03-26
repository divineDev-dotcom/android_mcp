// src/uiautomator/element-finder.ts — Find and interact with UI elements by selector
import { flattenTree, type UIElement } from './ui-tree-parser.js';
import { getUITreeCached, invalidateUITreeCache } from './ui-cache.js';
import { tap } from '../adb/input-controller.js';
import { deviceManager } from '../adb/device-manager.js';
import { createLogger } from '../utils/logger.js';
import { ElementNotFoundError, TimeoutError } from '../utils/errors.js';

const log = createLogger('element-finder');

export interface ElementSelector {
  text?: string;
  textContains?: string;
  resourceId?: string;
  className?: string;
  contentDesc?: string;
  contentDescContains?: string;
  clickable?: boolean;
  enabled?: boolean;
  packageName?: string;
}

export interface FoundElement {
  text: string;
  resourceId: string;
  className: string;
  contentDesc: string;
  bounds: UIElement['bounds'];
  clickable: boolean;
  enabled: boolean;
  scrollable: boolean;
}

/**
 * Match a UI element against a selector.
 */
function matchesSelector(element: UIElement, selector: ElementSelector): boolean {
  if (selector.text !== undefined && element.text !== selector.text) return false;
  if (selector.textContains !== undefined && !element.text.toLowerCase().includes(selector.textContains.toLowerCase())) return false;
  if (selector.resourceId !== undefined && element.resourceId !== selector.resourceId) return false;
  if (selector.className !== undefined && !element.className.includes(selector.className)) return false;
  if (selector.contentDesc !== undefined && element.contentDesc !== selector.contentDesc) return false;
  if (selector.contentDescContains !== undefined && !element.contentDesc.toLowerCase().includes(selector.contentDescContains.toLowerCase())) return false;
  if (selector.clickable !== undefined && element.clickable !== selector.clickable) return false;
  if (selector.enabled !== undefined && element.enabled !== selector.enabled) return false;
  if (selector.packageName !== undefined && element.packageName !== selector.packageName) return false;

  return true;
}

function toFoundElement(el: UIElement): FoundElement {
  return {
    text: el.text,
    resourceId: el.resourceId,
    className: el.className,
    contentDesc: el.contentDesc,
    bounds: el.bounds,
    clickable: el.clickable,
    enabled: el.enabled,
    scrollable: el.scrollable,
  };
}

/**
 * Find elements matching a selector in the current UI.
 */
export async function findElements(
  selector: ElementSelector,
  deviceId?: string
): Promise<FoundElement[]> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  const tree = await getUITreeCached(resolved);
  const allElements = flattenTree(tree);
  const matches = allElements.filter(el => matchesSelector(el, selector));

  log.info(`Found ${matches.length} element(s)`, { selector, deviceId: resolved });
  return matches.map(toFoundElement);
}

/**
 * Find a single element matching a selector. Throws if not found.
 */
export async function findElement(
  selector: ElementSelector,
  deviceId?: string
): Promise<FoundElement> {
  const found = await findElements(selector, deviceId);

  if (found.length === 0) {
    const selectorStr = Object.entries(selector)
      .map(([k, v]) => `${k}="${v}"`)
      .join(', ');
    throw new ElementNotFoundError(selectorStr, 'compound');
  }

  return found[0];
}

/**
 * Click on an element matching a selector (finds it, then taps its center).
 */
export async function clickElement(
  selector: ElementSelector,
  deviceId?: string
): Promise<FoundElement> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  const element = await findElement(selector, resolved);

  await tap(element.bounds.centerX, element.bounds.centerY, resolved);

  // Invalidate UI tree cache since we mutated the screen
  invalidateUITreeCache(resolved);

  log.info('Element clicked', {
    selector,
    center: { x: element.bounds.centerX, y: element.bounds.centerY },
    deviceId: resolved,
  });

  return element;
}

/**
 * Wait for an element to appear on screen, polling until timeout.
 */
export async function waitForElement(
  selector: ElementSelector,
  timeoutMs: number = 10000,
  pollIntervalMs: number = 1000,
  deviceId?: string
): Promise<FoundElement> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    try {
      const elements = await findElements(selector, resolved);
      if (elements.length > 0) {
        log.info('Element found after waiting', {
          selector,
          elapsedMs: Date.now() - startTime,
          deviceId: resolved,
        });
        return elements[0];
      }
    } catch (error) {
      // UI tree dump might fail transiently; keep trying
      log.debug('UI tree dump failed during wait, retrying...', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
  }

  const selectorStr = Object.entries(selector)
    .map(([k, v]) => `${k}="${v}"`)
    .join(', ');
  throw new TimeoutError(`waitForElement(${selectorStr})`, timeoutMs);
}

/**
 * Assert that an element exists in the current UI. Returns true/false.
 */
export async function assertElementExists(
  selector: ElementSelector,
  deviceId?: string
): Promise<{ exists: boolean; element?: FoundElement }> {
  try {
    const element = await findElement(selector, deviceId);
    return { exists: true, element };
  } catch {
    return { exists: false };
  }
}
