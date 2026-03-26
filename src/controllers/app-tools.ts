// src/controllers/app-tools.ts — MCP tool registrations for app management
// Enhanced with execution engine (loop detection) and action verification
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { listApps, openApp, closeApp, installApk, uninstallApp, getCurrentApp } from '../adb/app-manager.js';
import { metrics } from '../utils/metrics.js';
import { executionEngine } from '../automation/execution-engine.js';
import { capturePreActionState, verifyAction } from '../automation/action-verifier.js';
import { invalidateUITreeCache } from '../uiautomator/ui-cache.js';
import { invalidateScreenshotCache } from '../vision/screenshot-cache.js';
import { deviceManager } from '../adb/device-manager.js';

function invalidateCaches(deviceId: string): void {
  invalidateUITreeCache(deviceId);
  invalidateScreenshotCache(deviceId);
}

export function registerAppTools(server: McpServer): void {
  server.registerTool(
    'list_apps',
    {
      description: 'List installed applications on the Android device. By default shows third-party apps only.',
      inputSchema: {
        include_system: z.boolean().optional().default(false).describe('Include system apps in the list'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ include_system, device_id }) => {
      return await metrics.measure('list_apps', device_id || 'default', async () => {
        const apps = await listApps(device_id, include_system);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, count: apps.length, apps }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'open_app',
    {
      description: 'Launch an Android application by its package name (e.g. com.google.android.youtube). The app must be installed.',
      inputSchema: {
        package_name: z.string().describe('Android package name (e.g. com.google.android.youtube)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ package_name, device_id }) => {
      return await metrics.measure('open_app', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('open_app', { package_name }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({ success: false, blocked: true, reason: execCtx.blockReason, _context: execCtx.recentContext }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await openApp(package_name, device_id);
        invalidateCaches(resolved);
        const verification = await verifyAction('open_app', resolved, preHash);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              opened: result,
              _execution: { repeatCount: execCtx.repeatCount, verified: verification.verified, screenChanged: verification.screenChanged },
              _context: execCtx.recentContext,
            }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'close_app',
    {
      description: 'Force-stop an Android application by its package name.',
      inputSchema: {
        package_name: z.string().describe('Android package name to close'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ package_name, device_id }) => {
      return await metrics.measure('close_app', device_id || 'default', async () => {
        const resolved = await deviceManager.resolveDeviceId(device_id);
        const execCtx = executionEngine.preExecutionCheck('close_app', { package_name }, resolved);

        if (!execCtx.allowed) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({ success: false, blocked: true, reason: execCtx.blockReason, _context: execCtx.recentContext }, null, 2),
            }],
          };
        }

        const preHash = await capturePreActionState(resolved);
        const result = await closeApp(package_name, device_id);
        invalidateCaches(resolved);
        const verification = await verifyAction('close_app', resolved, preHash);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              closed: result,
              _execution: { repeatCount: execCtx.repeatCount, verified: verification.verified, screenChanged: verification.screenChanged },
              _context: execCtx.recentContext,
            }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'install_apk',
    {
      description: 'Install an APK file onto the Android device from a local file path.',
      inputSchema: {
        local_path: z.string().describe('Local filesystem path to the APK file'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ local_path, device_id }) => {
      return await metrics.measure('install_apk', device_id || 'default', async () => {
        const result = await installApk(local_path, device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, message: result }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'uninstall_app',
    {
      description: 'Uninstall an application from the Android device. Requires allowDestructiveOps to be enabled in server configuration.',
      inputSchema: {
        package_name: z.string().describe('Android package name to uninstall'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ package_name, device_id }) => {
      return await metrics.measure('uninstall_app', device_id || 'default', async () => {
        const result = await uninstallApp(package_name, device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, message: result }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'get_current_app',
    {
      description: 'Get the package name of the currently focused/foreground Android application.',
      inputSchema: {
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ device_id }) => {
      return await metrics.measure('get_current_app', device_id || 'default', async () => {
        const app = await getCurrentApp(device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, current_app: app }, null, 2),
          }],
        };
      });
    }
  );
}
