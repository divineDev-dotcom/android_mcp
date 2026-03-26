// src/controllers/device-tools.ts — MCP tool registrations for device management
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { deviceManager } from '../adb/device-manager.js';
import { metrics } from '../utils/metrics.js';
import { adbExec } from '../adb/adb-executor.js';
import { getConfig } from '../utils/config.js';

/** Wrap a tool handler to catch errors and return structured error responses */
function wrapHandler<T>(fn: () => Promise<T>): Promise<T> {
  return fn().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    const code = (error as any)?.code || 'UNKNOWN_ERROR';
    return {
      content: [{
        type: 'text' as const,
        text: JSON.stringify({ success: false, error: message, code }, null, 2),
      }],
    } as T;
  });
}

export function registerDeviceTools(server: McpServer): void {
  server.registerTool(
    'list_devices',
    {
      description: 'List all connected Android devices with their status and model information',
      inputSchema: {},
    },
    async () => {
      return await metrics.measure('list_devices', 'all', async () => {
        const devices = await deviceManager.listDevices();
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, devices }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'get_device_info',
    {
      description: 'Get detailed information about a connected Android device including model, Android version, SDK version, screen size, brand, and manufacturer',
      inputSchema: {
        device_id: z.string().optional().describe('Device serial number. If omitted, uses the only connected device.'),
      },
    },
    async ({ device_id }) => {
      return await metrics.measure('get_device_info', device_id || 'default', async () => {
        const info = await deviceManager.getDeviceInfo(device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, device: info }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'get_screen_size',
    {
      description: 'Get the screen resolution (width x height in pixels) of the connected Android device',
      inputSchema: {
        device_id: z.string().optional().describe('Device serial number. If omitted, uses the only connected device.'),
      },
    },
    async ({ device_id }) => {
      return await metrics.measure('get_screen_size', device_id || 'default', async () => {
        const size = await deviceManager.getScreenSize(device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, screen: size }, null, 2),
          }],
        };
      });
    }
  );

  // ─── Health Check ───
  server.registerTool(
    'health_check',
    {
      description: 'Check the health status of the MCP server and ADB connectivity. Returns server uptime, ADB availability, connected device count, and configuration summary.',
      inputSchema: {},
    },
    async () => {
      return wrapHandler(async () => {
        const config = getConfig();
        const startTime = Date.now();

        // Check ADB is available
        let adbAvailable = false;
        let adbVersion = 'unknown';
        try {
          const versionResult = await adbExec(['version']);
          adbAvailable = versionResult.exitCode === 0;
          const versionMatch = versionResult.stdout.match(/Android Debug Bridge version ([\d.]+)/);
          if (versionMatch) adbVersion = versionMatch[1];
        } catch {
          adbAvailable = false;
        }

        // Count connected devices
        let deviceCount = 0;
        let devices: Array<{ id: string; status: string }> = [];
        try {
          const deviceList = await deviceManager.listDevices();
          devices = deviceList.map(d => ({ id: d.id, status: d.status }));
          deviceCount = deviceList.filter(d => d.status === 'device').length;
        } catch {
          // ADB may not be available
        }

        const toolMetrics = metrics.getToolMetrics();
        const totalCalls = Object.values(toolMetrics).reduce((sum, m) => sum + m.totalCalls, 0);
        const totalFailures = Object.values(toolMetrics).reduce((sum, m) => sum + m.failureCount, 0);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              health: {
                status: adbAvailable && deviceCount > 0 ? 'healthy' : adbAvailable ? 'degraded' : 'unhealthy',
                adb: {
                  available: adbAvailable,
                  version: adbVersion,
                  path: config.adbPath,
                },
                devices: {
                  connected: deviceCount,
                  list: devices,
                },
                server: {
                  version: '1.0.0',
                  checkDurationMs: Date.now() - startTime,
                },
                config: {
                  maxActionsPerMinute: config.maxActionsPerMinute,
                  commandTimeoutMs: config.commandTimeoutMs,
                  maxRetries: config.maxRetries,
                  allowDestructiveOps: config.allowDestructiveOps,
                  allowedDeviceCount: config.allowedDevices.length,
                },
                metrics: {
                  totalToolCalls: totalCalls,
                  totalFailures: totalFailures,
                  successRate: totalCalls > 0 ? `${Math.round(((totalCalls - totalFailures) / totalCalls) * 100)}%` : 'N/A',
                },
              },
            }, null, 2),
          }],
        };
      });
    }
  );
}
