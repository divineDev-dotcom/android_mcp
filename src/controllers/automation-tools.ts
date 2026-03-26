// src/controllers/automation-tools.ts — MCP tool registrations for automation, testing, and recording
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { actionRecorder } from '../automation/action-recorder.js';
import { replayRecording } from '../automation/action-replayer.js';
import { runTestScenario, type TestStep } from '../automation/test-runner.js';
import { smartClick } from '../accessibility/smart-executor.js';
import { stateTracker } from '../automation/state-tracker.js';
import { executionEngine } from '../automation/execution-engine.js';
import { metrics } from '../utils/metrics.js';
import { getScreenshotCacheStats } from '../vision/screenshot-cache.js';
import { uiTreeCache } from '../uiautomator/ui-cache.js';
import type { ElementSelector } from '../uiautomator/element-finder.js';

const selectorSchema = z.object({
  text: z.string().optional(),
  textContains: z.string().optional(),
  resourceId: z.string().optional(),
  className: z.string().optional(),
  contentDesc: z.string().optional(),
  contentDescContains: z.string().optional(),
  clickable: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

export function registerAutomationTools(server: McpServer): void {
  // ─── Smart Click (Multi-strategy) ───
  server.registerTool(
    'smart_click',
    {
      description: 'Intelligently click an element using multiple strategies: UIAutomator → Accessibility → Vision → Coordinates fallback. This is the most reliable way to click elements.',
      inputSchema: {
        selector: selectorSchema.describe('Element selector criteria'),
        fallback_x: z.number().optional().describe('Fallback X coordinate if all strategies fail'),
        fallback_y: z.number().optional().describe('Fallback Y coordinate if all strategies fail'),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ selector, fallback_x, fallback_y, device_id }) => {
      return await metrics.measure('smart_click', device_id || 'default', async () => {
        const fallback = (fallback_x !== undefined && fallback_y !== undefined)
          ? { x: fallback_x, y: fallback_y }
          : undefined;

        const result = await smartClick(selector as ElementSelector, fallback, device_id);
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: result.success,
              method: result.method,
              coordinates: result.coordinates,
              fallbackReason: result.fallbackReason,
              requiresVerification: result.requiresVerification,
              strategyChain: result.strategyChain,
            }, null, 2),
          }],
        };
      });
    }
  );

  // ─── Test Scenario Runner ───
  server.registerTool(
    'run_test_scenario',
    {
      description: 'Execute an ordered test scenario with multiple steps and assertions. Each step performs an action and optionally verifies the result. Returns detailed pass/fail results per step.',
      inputSchema: {
        name: z.string().describe('Name of the test scenario'),
        steps: z.array(z.object({
          name: z.string().describe('Step name'),
          action: z.string().describe('Action: tap, swipe, input_text, press_key, open_app, close_app, click_element, wait_for_element, wait'),
          args: z.record(z.unknown()).describe('Action arguments'),
          assert: z.object({
            type: z.enum(['element_exists', 'element_not_exists', 'text_visible']),
            selector: selectorSchema.optional(),
            text: z.string().optional(),
            timeoutMs: z.number().optional(),
          }).optional().describe('Optional assertion to verify after action'),
          delayAfter: z.number().optional().describe('Delay in ms after action'),
        })).describe('Ordered list of test steps'),
        stop_on_failure: z.boolean().optional().default(false),
        device_id: z.string().optional().describe('Device serial number'),
      },
    },
    async ({ name, steps, stop_on_failure, device_id }) => {
      return await metrics.measure('run_test_scenario', device_id || 'default', async () => {
        const result = await runTestScenario(name, steps as TestStep[], {
          deviceId: device_id,
          stopOnFailure: stop_on_failure,
          captureScreenshotsOnFailure: false, // Don't include base64 screenshots in results to save space
        });
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: result.failed === 0,
              scenario: result.name,
              summary: {
                total: result.totalSteps,
                passed: result.passed,
                failed: result.failed,
                skipped: result.skipped,
                durationMs: result.durationMs,
              },
              results: result.results,
            }, null, 2),
          }],
        };
      });
    }
  );

  // ─── Action Recording ───
  server.registerTool(
    'start_recording',
    {
      description: 'Start recording actions to create a macro. All subsequent tool calls will be recorded. Use stop_recording to save.',
      inputSchema: {
        name: z.string().describe('Name for this recording'),
        device_id: z.string().optional().default('default').describe('Device serial number'),
      },
    },
    async ({ name, device_id }) => {
      const id = actionRecorder.startRecording(name, device_id || 'default');
      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({ success: true, recording_id: id, name }, null, 2),
        }],
      };
    }
  );

  server.registerTool(
    'stop_recording',
    {
      description: 'Stop the active recording and save it to disk.',
      inputSchema: {
        recording_id: z.string().describe('Recording ID from start_recording'),
      },
    },
    async ({ recording_id }) => {
      const recording = actionRecorder.stopRecording(recording_id);
      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({
            success: true,
            recording: {
              id: recording.id,
              name: recording.name,
              actionCount: recording.actions.length,
            },
          }, null, 2),
        }],
      };
    }
  );

  server.registerTool(
    'replay_recording',
    {
      description: 'Replay a previously recorded action sequence.',
      inputSchema: {
        recording_path: z.string().describe('File path to the recording JSON file'),
        delay_between_actions: z.number().optional().default(500).describe('Delay between actions in ms'),
        stop_on_error: z.boolean().optional().default(false),
        device_id: z.string().optional().describe('Override the device ID from the recording'),
      },
    },
    async ({ recording_path, delay_between_actions, stop_on_error, device_id }) => {
      return await metrics.measure('replay_recording', device_id || 'default', async () => {
        const recording = actionRecorder.loadRecording(recording_path);
        const result = await replayRecording(recording, {
          delayBetweenActions: delay_between_actions,
          stopOnError: stop_on_error,
          deviceId: device_id,
        });
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({
              success: result.failureCount === 0,
              summary: {
                total: result.totalActions,
                succeeded: result.successCount,
                failed: result.failureCount,
              },
              results: result.results,
            }, null, 2),
          }],
        };
      });
    }
  );

  server.registerTool(
    'list_recordings',
    {
      description: 'List all saved action recordings/macros.',
      inputSchema: {},
    },
    async () => {
      const recordings = actionRecorder.listRecordings();
      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({ success: true, recordings }, null, 2),
        }],
      };
    }
  );

  // ─── State & Metrics ───
  server.registerTool(
    'get_device_state',
    {
      description: 'Get the current tracked state of a device including current app, screen history, and recent actions. Useful for understanding context.',
      inputSchema: {
        device_id: z.string().optional().default('default').describe('Device serial number'),
      },
    },
    async ({ device_id }) => {
      const summary = stateTracker.getStateSummary(device_id || 'default');
      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({ success: true, state: summary }, null, 2),
        }],
      };
    }
  );

  server.registerTool(
    'get_metrics',
    {
      description: 'Get performance metrics and action history for the MCP server. Shows per-tool latency, success/failure counts.',
      inputSchema: {},
    },
    async () => {
      const toolMetrics = metrics.getToolMetrics();
      const recentHistory = metrics.getHistory(20);
      const screenshotCacheStats = getScreenshotCacheStats();
      const uiCacheStats = uiTreeCache.stats();
      const isLooping: Record<string, boolean> = {};

      // Check loop status for known devices
      for (const key of Object.keys(toolMetrics)) {
        // Not per-device, skip
      }

      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({
            success: true,
            toolMetrics,
            caches: {
              screenshotCache: screenshotCacheStats,
              uiTreeCache: uiCacheStats,
            },
            recentActions: recentHistory.map(h => ({
              tool: h.tool,
              device: h.deviceId,
              durationMs: h.durationMs,
              success: h.success,
              ago: `${Math.round((Date.now() - h.timestamp) / 1000)}s`,
            })),
          }, null, 2),
        }],
      };
    }
  );
}
