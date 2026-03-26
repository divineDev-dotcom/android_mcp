// src/controllers/file-tools.ts — MCP tool registrations for file system operations
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { listFiles, pullFile, pushFile } from '../adb/file-manager.js';
import { metrics } from '../utils/metrics.js';

export function registerFileTools(server: McpServer): void {
  server.registerTool(
    'list_files',
    {
      description: 'List files and directories at a given path on the Android device. Returns file names, types, sizes, and permissions.',
      inputSchema: {
        path: z.string().describe('Absolute path on the Android device (e.g. /sdcard/Download)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ path, device_id }) => {
      return await metrics.measure('list_files', device_id || 'default', async () => {
        const files = await listFiles(path, device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, path, count: files.length, files }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'pull_file',
    {
      description: 'Download a file from the Android device to the local machine.',
      inputSchema: {
        remote_path: z.string().describe('Absolute path on the Android device'),
        local_path: z.string().describe('Local filesystem path to save the file to'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ remote_path, local_path, device_id }) => {
      return await metrics.measure('pull_file', device_id || 'default', async () => {
        const result = await pullFile(remote_path, local_path, device_id);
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
    'push_file',
    {
      description: 'Upload a file from the local machine to the Android device.',
      inputSchema: {
        local_path: z.string().describe('Local filesystem path of the file to upload'),
        remote_path: z.string().describe('Absolute path on the Android device to save to'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ local_path, remote_path, device_id }) => {
      return await metrics.measure('push_file', device_id || 'default', async () => {
        const result = await pushFile(local_path, remote_path, device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ success: true, message: result }, null, 2),
          }],
        };
      });
    }
  );
}
