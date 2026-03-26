// src/controllers/vision-tools.ts — MCP tool registrations for vision/screenshot operations
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { captureScreenshot, captureScreenshotBuffer } from '../vision/screenshot.js';
import { compareScreenshots } from '../vision/screen-diff.js';
import { analyzeScreen, detectElementsVisually } from '../vision/visual-analyzer.js';
import { metrics } from '../utils/metrics.js';

// Store last screenshot buffer per device for diffing
const lastScreenshots: Map<string, Buffer> = new Map();

export function registerVisionTools(server: McpServer): void {
  server.registerTool(
    'capture_screenshot',
    {
      description: 'Capture a screenshot of the current Android device screen. Returns a base64-encoded PNG image that can be displayed or analyzed visually. Use this to see what is currently on screen.',
      inputSchema: {
        save_to_disk: z.boolean().optional().default(false).describe('Save the screenshot to disk as well'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ save_to_disk, device_id }) => {
      return await metrics.measure('capture_screenshot', device_id || 'default', async () => {
        const result = await captureScreenshot(device_id, { save: save_to_disk });

        // Store for diffing
        const deviceKey = device_id || 'default';
        const rawBuffer = await captureScreenshotBuffer(device_id);
        lastScreenshots.set(deviceKey, rawBuffer);

        const content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }> = [];

        // Return the image as both image content and text metadata
        content.push({
          type: 'image' as const,
          data: result.base64,
          mimeType: 'image/png',
        });

        content.push({
          type: 'text' as const,
          text: JSON.stringify({
            success: true,
            width: result.width,
            height: result.height,
            timestamp: result.timestamp,
            ...(result.savedPath ? { savedPath: result.savedPath } : {}),
          }, null, 2),
        });

        return { content };
      });
    }
  );

  server.registerTool(
    'analyze_screen',
    {
      description: 'Capture a screenshot and analyze the screen content. Returns both the visual screenshot and a text summary of the UI tree for comprehensive screen understanding. Use this when you need to understand the full screen context.',
      inputSchema: {
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ device_id }) => {
      return await metrics.measure('analyze_screen', device_id || 'default', async () => {
        const analysis = await analyzeScreen(device_id);

        const content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }> = [];

        content.push({
          type: 'image' as const,
          data: analysis.screenshot.base64,
          mimeType: 'image/png',
        });

        content.push({
          type: 'text' as const,
          text: JSON.stringify({
            success: true,
            screenSize: analysis.screenSize,
            deviceInfo: analysis.deviceInfo,
            uiSummary: analysis.uiSummary,
          }, null, 2),
        });

        return { content };
      });
    }
  );

  server.registerTool(
    'detect_elements_visually',
    {
      description: 'Detect interactive elements on the screen using a combination of screenshots and UI tree analysis. Returns a list of all clickable/focusable elements with their coordinates and descriptions. Use this when you need to find elements to interact with.',
      inputSchema: {
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ device_id }) => {
      return await metrics.measure('detect_elements_visually', device_id || 'default', async () => {
        const detection = await detectElementsVisually(device_id);

        const content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }> = [];

        content.push({
          type: 'image' as const,
          data: detection.screenshot.base64,
          mimeType: 'image/png',
        });

        content.push({
          type: 'text' as const,
          text: JSON.stringify({
            success: true,
            interactiveElements: detection.interactiveElements,
            elementCount: detection.interactiveElements.length,
            uiTree: detection.uiTree,
          }, null, 2),
        });

        return { content };
      });
    }
  );

  server.registerTool(
    'compare_screenshots',
    {
      description: 'Compare the current screen with the previously captured screenshot to detect changes. Returns the percentage of pixels that changed and whether the screen has significantly changed. Useful for verifying that an action had an effect.',
      inputSchema: {
        threshold: z.number().optional().default(5).describe('Minimum change percentage to be considered "changed" (default: 5)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ threshold, device_id }) => {
      return await metrics.measure('compare_screenshots', device_id || 'default', async () => {
        const deviceKey = device_id || 'default';
        const previousBuffer = lastScreenshots.get(deviceKey);

        if (!previousBuffer) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                error: 'No previous screenshot to compare with. Call capture_screenshot first.',
              }, null, 2),
            }],
          };
        }

        const currentBuffer = await captureScreenshotBuffer(device_id);
        const diff = await compareScreenshots(previousBuffer, currentBuffer, threshold);

        // Update stored screenshot
        lastScreenshots.set(deviceKey, currentBuffer);

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              diff: {
                changePercentage: diff.changePercentage,
                hasChanged: diff.hasChanged,
                totalPixels: diff.totalPixels,
                changedPixels: diff.changedPixels,
              },
            }, null, 2),
          }],
        };
      });
    }
  );
}
