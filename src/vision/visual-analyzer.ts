// src/vision/visual-analyzer.ts — Vision-based analysis for AI consumption
import { captureScreenshot, type ScreenshotResult } from './screenshot.js';
import { getUITree, summarizeTree } from '../uiautomator/ui-tree-parser.js';
import { deviceManager } from '../adb/device-manager.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('visual-analyzer');

export interface ScreenAnalysis {
  /** Base64 screenshot image (for AI model vision analysis) */
  screenshot: ScreenshotResult;
  /** Text summary of the UI tree (best effort, may be empty if dump fails) */
  uiSummary: string;
  /** Screen dimensions */
  screenSize: { width: number; height: number };
  /** Device info context */
  deviceInfo: string;
}

/**
 * Capture a screenshot and return it in a format suitable for AI visual analysis.
 * Returns both the image and any available UI tree context.
 */
export async function analyzeScreen(deviceId?: string): Promise<ScreenAnalysis> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  // Capture screenshot
  const screenshot = await captureScreenshot(resolved, {
    resize: { width: 1080, height: 1920 },
  });

  // Try to get UI tree summary (best effort)
  let uiSummary = '';
  try {
    const tree = await getUITree(resolved);
    uiSummary = summarizeTree(tree);
  } catch (error) {
    log.warn('UI tree dump failed during analysis, proceeding with screenshot only', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const screenSize = await deviceManager.getScreenSize(resolved);

  return {
    screenshot,
    uiSummary,
    screenSize,
    deviceInfo: `Screen: ${screenSize.width}x${screenSize.height}`,
  };
}

/**
 * Detect UI elements visually by capturing screenshot and UI tree together.
 * Returns comprehensive screen state for AI-driven element detection.
 */
export async function detectElementsVisually(deviceId?: string): Promise<{
  screenshot: ScreenshotResult;
  uiTree: string;
  interactiveElements: Array<{
    description: string;
    centerX: number;
    centerY: number;
    bounds: string;
  }>;
}> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  const screenshot = await captureScreenshot(resolved);

  let uiTree = '';
  const interactiveElements: Array<{
    description: string;
    centerX: number;
    centerY: number;
    bounds: string;
  }> = [];

  try {
    const tree = await getUITree(resolved);
    uiTree = summarizeTree(tree);

    // Extract interactive elements
    const { flattenTree } = await import('../uiautomator/ui-tree-parser.js');
    const allElements = flattenTree(tree);

    for (const el of allElements) {
      if ((el.clickable || el.focusable) && el.bounds.width > 0 && el.bounds.height > 0) {
        const desc = el.text || el.contentDesc || el.resourceId || el.className.split('.').pop() || 'unknown';
        interactiveElements.push({
          description: desc,
          centerX: el.bounds.centerX,
          centerY: el.bounds.centerY,
          bounds: `[${el.bounds.left},${el.bounds.top}][${el.bounds.right},${el.bounds.bottom}]`,
        });
      }
    }
  } catch (error) {
    log.warn('UI tree unavailable for visual detection', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  log.info('Visual detection completed', {
    deviceId: resolved,
    interactiveCount: interactiveElements.length,
  });

  return { screenshot, uiTree, interactiveElements };
}
