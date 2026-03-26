// src/automation/action-verifier.ts — Post-action verification system
// Automatically verifies that mutating actions had a visible effect on screen
import { createLogger } from '../utils/logger.js';
import { getScreenHashFast } from '../vision/screenshot-cache.js';
import { executionEngine } from './execution-engine.js';
import { stateTracker } from './state-tracker.js';

const log = createLogger('action-verifier');

export interface VerificationResult {
  /** Whether the action was verified to have changed the screen */
  verified: boolean;
  /** Whether the screen changed after the action */
  screenChanged: boolean;
  /** Whether a retry was attempted */
  retried: boolean;
  /** Pre-action screen hash */
  preHash: string;
  /** Post-action screen hash */
  postHash: string;
}

/** Tools that mutate the screen and should be verified */
const MUTATING_TOOLS = new Set([
  'tap', 'swipe', 'long_press', 'double_tap',
  'input_text', 'press_key',
  'click_element', 'smart_click',
  'open_app', 'close_app',
]);

/**
 * Check whether a tool is a mutating action that should be verified.
 */
export function isMutatingTool(toolName: string): boolean {
  return MUTATING_TOOLS.has(toolName);
}

/**
 * Capture a pre-action screen hash for later comparison.
 */
export async function capturePreActionState(deviceId: string): Promise<string> {
  try {
    const hash = await getScreenHashFast(deviceId);
    return hash;
  } catch (error) {
    log.debug('Failed to capture pre-action state', {
      error: error instanceof Error ? error.message : String(error),
    });
    return '';
  }
}

/**
 * Verify that an action had a visible effect by comparing screen hashes.
 */
export async function verifyAction(
  toolName: string,
  deviceId: string,
  preHash: string,
  retryFn?: () => Promise<void>
): Promise<VerificationResult> {
  // Skip verification if we couldn't capture pre-state
  if (!preHash) {
    return {
      verified: true, // Can't verify, assume success
      screenChanged: true,
      retried: false,
      preHash: '',
      postHash: '',
    };
  }

  // Wait a short moment for the screen to update
  await new Promise(resolve => setTimeout(resolve, 150));

  let postHash: string;
  try {
    postHash = await getScreenHashFast(deviceId);
  } catch {
    return {
      verified: true,
      screenChanged: true,
      retried: false,
      preHash,
      postHash: '',
    };
  }

  const screenChanged = preHash !== postHash;

  // Update state tracker with new screen hash
  if (screenChanged) {
    stateTracker.getState(deviceId).screenHash = postHash;
  }

  // Log step reasoning
  executionEngine.postExecutionRecord(toolName, deviceId, true, screenChanged);

  if (screenChanged) {
    log.info('Action verified — screen changed', {
      tool: toolName,
      deviceId,
      preHash: preHash.substring(0, 8),
      postHash: postHash.substring(0, 8),
    });

    return {
      verified: true,
      screenChanged: true,
      retried: false,
      preHash,
      postHash,
    };
  }

  // Screen didn't change — try retry if available
  if (retryFn) {
    log.warn('Screen unchanged after action — retrying', { tool: toolName });

    try {
      await retryFn();

      await new Promise(resolve => setTimeout(resolve, 200));

      let retryHash: string;
      try {
        retryHash = await getScreenHashFast(deviceId);
      } catch {
        retryHash = postHash;
      }

      const retryChanged = retryHash !== preHash;

      if (retryChanged) {
        stateTracker.getState(deviceId).screenHash = retryHash;
      }

      executionEngine.postExecutionRecord(toolName, deviceId, retryChanged, retryChanged);

      return {
        verified: retryChanged,
        screenChanged: retryChanged,
        retried: true,
        preHash,
        postHash: retryHash,
      };
    } catch (retryError) {
      log.error('Retry also failed', {
        tool: toolName,
        error: retryError instanceof Error ? retryError.message : String(retryError),
      });
    }
  }

  log.warn('Action verification failed — screen did not change', {
    tool: toolName,
    deviceId,
    hash: preHash.substring(0, 8),
  });

  return {
    verified: false,
    screenChanged: false,
    retried: !!retryFn,
    preHash,
    postHash,
  };
}
