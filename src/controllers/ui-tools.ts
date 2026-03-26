// src/controllers/ui-tools.ts — MCP tool registrations for UIAutomator operations
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getUITree, summarizeTree, flattenTree } from '../uiautomator/ui-tree-parser.js';
import { findElement, findElements, clickElement, waitForElement, assertElementExists, type ElementSelector } from '../uiautomator/element-finder.js';
import { metrics } from '../utils/metrics.js';

const selectorSchema = z.object({
  text: z.string().optional().describe('Exact text match'),
  textContains: z.string().optional().describe('Partial text match (case-insensitive)'),
  resourceId: z.string().optional().describe('Resource ID (e.g. com.app:id/button)'),
  className: z.string().optional().describe('Class name (e.g. android.widget.Button)'),
  contentDesc: z.string().optional().describe('Content description (accessibility label)'),
  contentDescContains: z.string().optional().describe('Partial content description match'),
  clickable: z.boolean().optional().describe('Filter by clickable state'),
  enabled: z.boolean().optional().describe('Filter by enabled state'),
  packageName: z.string().optional().describe('Filter by package name'),
});

export function registerUITools(server: McpServer): void {
  server.registerTool(
    'get_ui_tree',
    {
      description: 'Capture the current UI hierarchy from the Android screen. Returns a structured representation of all visible UI elements with their properties, text, bounds, and states. This is the primary way to understand what is currently on screen.',
      inputSchema: {
        format: z.enum(['summary', 'full']).optional().default('summary').describe('Output format: "summary" (readable, compact) or "full" (complete JSON tree)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ format, device_id }) => {
      return await metrics.measure('get_ui_tree', device_id || 'default', async () => {
        const tree = await getUITree(device_id);

        if (format === 'full') {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({ success: true, tree }, null, 2),
            }],
          };
        }

        // Summary format — more AI-friendly
        const summary = summarizeTree(tree);
        const allElements = flattenTree(tree);
        const clickableCount = allElements.filter(e => e.clickable).length;
        const textElements = allElements.filter(e => e.text).length;

        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              stats: {
                totalElements: allElements.length,
                clickableElements: clickableCount,
                textElements: textElements,
              },
              uiTree: summary,
            }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'find_element',
    {
      description: 'Find a UI element on the Android screen matching the given selector criteria. Returns the first matching element with its properties and bounds. Use this to locate buttons, text fields, or any UI component before interacting with it.',
      inputSchema: {
        selector: selectorSchema.describe('Element selector with one or more criteria'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ selector, device_id }) => {
      return await metrics.measure('find_element', device_id || 'default', async () => {
        try {
          const elements = await findElements(selector as ElementSelector, device_id);
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                success: true,
                found: elements.length,
                elements: elements.slice(0, 10), // Limit to first 10
              }, null, 2),
            }],
          };
        } catch (error) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                error: error instanceof Error ? error.message : String(error),
              }, null, 2),
            }],
          };
        }
      });
    }
  );

  server.registerTool(
    'click_element',
    {
      description: 'Find a UI element matching the selector and tap its center. This is the preferred way to interact with UI elements rather than using raw coordinates.',
      inputSchema: {
        selector: selectorSchema.describe('Element selector to find and click'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ selector, device_id }) => {
      return await metrics.measure('click_element', device_id || 'default', async () => {
        const element = await clickElement(selector as ElementSelector, device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              clicked: {
                text: element.text,
                resourceId: element.resourceId,
                center: { x: element.bounds.centerX, y: element.bounds.centerY },
              },
            }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'wait_for_element',
    {
      description: 'Wait for a UI element to appear on screen within a timeout period. Useful after navigation, loading screens, or animations. Polls the UI tree at regular intervals until the element is found.',
      inputSchema: {
        selector: selectorSchema.describe('Element selector to wait for'),
        timeout_ms: z.number().optional().default(10000).describe('Maximum wait time in milliseconds (default: 10000)'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ selector, timeout_ms, device_id }) => {
      return await metrics.measure('wait_for_element', device_id || 'default', async () => {
        try {
          const element = await waitForElement(selector as ElementSelector, timeout_ms, undefined, device_id);
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                success: true,
                found: true,
                element,
              }, null, 2),
            }],
          };
        } catch (error) {
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                success: false,
                found: false,
                error: error instanceof Error ? error.message : String(error),
              }, null, 2),
            }],
          };
        }
      });
    }
  );

  server.registerTool(
    'assert_element_exists',
    {
      description: 'Check whether a UI element exists on the current screen. Returns true/false without throwing an error. Useful for test assertions and conditional logic.',
      inputSchema: {
        selector: selectorSchema.describe('Element selector to check'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ selector, device_id }) => {
      return await metrics.measure('assert_element_exists', device_id || 'default', async () => {
        const result = await assertElementExists(selector as ElementSelector, device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: true,
              exists: result.exists,
              element: result.element || null,
            }, null, 2),
          }],
        };
      });
    }
  );
}
