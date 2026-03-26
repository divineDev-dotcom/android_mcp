// src/automation/action-replayer.ts — Replay recorded action sequences
import { createLogger } from '../utils/logger.js';
import type { Recording, RecordedAction } from './action-recorder.js';
import { tap, swipe, longPress, doubleTap, inputText, pressKey } from '../adb/input-controller.js';
import { openApp, closeApp } from '../adb/app-manager.js';
import { clickElement } from '../uiautomator/element-finder.js';

const log = createLogger('action-replayer');

export interface ReplayResult {
  totalActions: number;
  successCount: number;
  failureCount: number;
  results: Array<{
    actionId: string;
    tool: string;
    success: boolean;
    error?: string;
    durationMs: number;
  }>;
}

/**
 * Replay a recorded sequence of actions.
 */
export async function replayRecording(
  recording: Recording,
  options: {
    delayBetweenActions?: number;
    stopOnError?: boolean;
    deviceId?: string;
  } = {}
): Promise<ReplayResult> {
  const {
    delayBetweenActions = 500,
    stopOnError = false,
    deviceId = recording.deviceId,
  } = options;

  const result: ReplayResult = {
    totalActions: recording.actions.length,
    successCount: 0,
    failureCount: 0,
    results: [],
  };

  log.info('Replaying recording', {
    id: recording.id,
    name: recording.name,
    actionCount: recording.actions.length,
    deviceId,
  });

  for (const action of recording.actions) {
    const start = Date.now();
    let success = true;
    let error: string | undefined;

    try {
      await executeAction(action, deviceId);
    } catch (err) {
      success = false;
      error = err instanceof Error ? err.message : String(err);
      log.error('Replay action failed', { actionId: action.id, tool: action.tool, error });

      if (stopOnError) {
        result.results.push({
          actionId: action.id,
          tool: action.tool,
          success: false,
          error,
          durationMs: Date.now() - start,
        });
        result.failureCount++;
        break;
      }
    }

    result.results.push({
      actionId: action.id,
      tool: action.tool,
      success,
      error,
      durationMs: Date.now() - start,
    });

    if (success) result.successCount++;
    else result.failureCount++;

    // Delay between actions
    if (delayBetweenActions > 0) {
      await new Promise(resolve => setTimeout(resolve, delayBetweenActions));
    }
  }

  log.info('Replay completed', {
    id: recording.id,
    success: result.successCount,
    failures: result.failureCount,
  });

  return result;
}

/**
 * Execute a single recorded action.
 */
async function executeAction(action: RecordedAction, deviceId?: string): Promise<void> {
  const args = action.args;

  switch (action.tool) {
    case 'tap':
      await tap(args.x as number, args.y as number, deviceId);
      break;
    case 'swipe':
      await swipe(
        args.x1 as number, args.y1 as number,
        args.x2 as number, args.y2 as number,
        (args.duration as number) || 300,
        deviceId
      );
      break;
    case 'long_press':
      await longPress(args.x as number, args.y as number, (args.duration as number) || 1000, deviceId);
      break;
    case 'double_tap':
      await doubleTap(args.x as number, args.y as number, deviceId);
      break;
    case 'input_text':
      await inputText(args.text as string, deviceId);
      break;
    case 'press_key':
      await pressKey(args.keycode as string, deviceId);
      break;
    case 'open_app':
      await openApp(args.package_name as string, deviceId);
      break;
    case 'close_app':
      await closeApp(args.package_name as string, deviceId);
      break;
    case 'click_element':
      await clickElement(args.selector as Record<string, unknown>, deviceId);
      break;
    default:
      log.warn(`Unknown action tool for replay: ${action.tool}`);
  }
}
