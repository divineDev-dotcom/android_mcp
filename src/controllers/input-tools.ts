// src/controllers/input-tools.ts — MCP tool registrations for touch/key input
// Enhanced with execution engine (loop detection) and action verification
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { tap, swipe, longPress, doubleTap, inputText, pressKey } from '../adb/input-controller.js';
import { metrics } from '../utils/metrics.js';
import { executionEngine } from '../automation/execution-engine.js';
import { capturePreActionState, verifyAction } from '../automation/action-verifier.js';
import { invalidateUITreeCache } from '../uiautomator/ui-cache.js';
import { invalidateScreenshotCache } from '../vision/screenshot-cache.js';
import { deviceManager } from '../adb/device-manager.js';

/** Invalidate caches after a mutating action */
function invalidateCaches(deviceId: string): void {
  invalidateUITreeCache(deviceId);
  invalidateScreenshotCache(deviceId);
}

/** Build a verified response with execution context and verification metadata */
function buildVerifiedResponse(
  toolResult: Record<string, unknown>,
  execCtx: ReturnType<typeof executionEngine.preExecutionCheck>,
  verification?: { verified: boolean; screenChanged: boolean; retried: boolean }
) {
  return {
    content: [{
      type: 'text' as const,
      text: JSON.stringify({
        success: true,
        ...toolResult,
        _execution: {
          repeatCount: execCtx.repeatCount,
          ...(verification ? {
            verified: verification.verified,
            screenChanged: verification.screenChanged,
            retried: verification.retried,
          } : {}),
        },
        _context: execCtx.recentContext,
      }, null, 2),
    }],
  };
}

export function registerInputTools(server: McpServer): void {
  server.registerTool(
    'tap',
    {
      description: 'Tap at specific coordinates on the Android screen. Coordinates can be absolute pixels or normalized (0-1 range, will be scaled to screen size).',
      inputSchema: {
        x: z.number().describe('X coordinate (pixels or 0-1 normalized)'),
        y: z.number().describe('Y coordinate (pixels or 0-1 normalized)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ x, y, device_id }) => {
      return await metrics.measure('tap', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('tap', { x, y }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                blocked: true,
                reason: execCtx.blockReason,
                _context: execCtx.recentContext,
              }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await tap(x, y, resolved);
        invalidateCaches(resolved);
        const verification = await verifyAction('tap', resolved, preHash);

        return buildVerifiedResponse({ tapped: result }, execCtx, verification);
      });
    }
  );

  server.registerTool(
    'swipe',
    {
      description: 'Swipe from one point to another on the Android screen. Useful for scrolling, swiping between pages, or drag gestures.',
      inputSchema: {
        x1: z.number().describe('Start X coordinate'),
        y1: z.number().describe('Start Y coordinate'),
        x2: z.number().describe('End X coordinate'),
        y2: z.number().describe('End Y coordinate'),
        duration: z.number().optional().default(300).describe('Swipe duration in milliseconds (default: 300)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ x1, y1, x2, y2, duration, device_id }) => {
      return await metrics.measure('swipe', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('swipe', { x1, y1, x2, y2, duration }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                blocked: true,
                reason: execCtx.blockReason,
                _context: execCtx.recentContext,
              }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await swipe(x1, y1, x2, y2, duration, device_id);
        invalidateCaches(resolved);
        const verification = await verifyAction('swipe', resolved, preHash);

        return buildVerifiedResponse({ swipe: result }, execCtx, verification);
      });
    }
  );

  server.registerTool(
    'long_press',
    {
      description: 'Long press at specific coordinates on the Android screen. Useful for context menus, drag initiation, or selection.',
      inputSchema: {
        x: z.number().describe('X coordinate'),
        y: z.number().describe('Y coordinate'),
        duration: z.number().optional().default(1000).describe('Press duration in milliseconds (default: 1000)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ x, y, duration, device_id }) => {
      return await metrics.measure('long_press', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('long_press', { x, y, duration }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({ success: false, blocked: true, reason: execCtx.blockReason, _context: execCtx.recentContext }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await longPress(x, y, duration, device_id);
        invalidateCaches(resolved);
        const verification = await verifyAction('long_press', resolved, preHash);

        return buildVerifiedResponse({ pressed: result }, execCtx, verification);
      });
    }
  );

  server.registerTool(
    'double_tap',
    {
      description: 'Double tap at specific coordinates on the Android screen. Useful for zooming or selecting text.',
      inputSchema: {
        x: z.number().describe('X coordinate'),
        y: z.number().describe('Y coordinate'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ x, y, device_id }) => {
      return await metrics.measure('double_tap', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('double_tap', { x, y }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({ success: false, blocked: true, reason: execCtx.blockReason, _context: execCtx.recentContext }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await doubleTap(x, y, device_id);
        invalidateCaches(resolved);
        const verification = await verifyAction('double_tap', resolved, preHash);

        return buildVerifiedResponse({ double_tapped: result }, execCtx, verification);
      });
    }
  );

  server.registerTool(
    'input_text',
    {
      description: 'Type text into the currently focused input field on the Android device. The field must already be focused (tapped).',
      inputSchema: {
        text: z.string().describe('Text to type into the focused field'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ text, device_id }) => {
      return await metrics.measure('input_text', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('input_text', { text }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({ success: false, blocked: true, reason: execCtx.blockReason, _context: execCtx.recentContext }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await inputText(text, device_id);
        invalidateCaches(resolved);
        const verification = await verifyAction('input_text', resolved, preHash);

        return buildVerifiedResponse({ typed: result }, execCtx, verification);
      });
    }
  );

  server.registerTool(
    'press_key',
    {
      description: 'Press a hardware/software key on the Android device. Common keycodes: HOME, BACK, MENU, ENTER, VOLUME_UP, VOLUME_DOWN, POWER, DEL, TAB, SPACE, APP_SWITCH, SEARCH, CAMERA.',
      inputSchema: {
        keycode: z.string().describe('Android keycode name (e.g. HOME, BACK, ENTER, VOLUME_UP) or numeric code'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ keycode, device_id }) => {
      return await metrics.measure('press_key', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('press_key', { keycode }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({ success: false, blocked: true, reason: execCtx.blockReason, _context: execCtx.recentContext }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await pressKey(keycode, device_id);
        invalidateCaches(resolved);
        const verification = await verifyAction('press_key', resolved, preHash);

        return buildVerifiedResponse({ pressed_key: result }, execCtx, verification);
      });
    }
  );
}
