// src/automation/execution-engine.ts — Central execution intelligence
// Loop detection, action deduplication, step reasoning, history-aware context
import { createLogger } from '../utils/logger.js';
import { stateTracker } from './state-tracker.js';
import { createHash } from 'crypto';

const log = createLogger('execution-engine');

export interface ActionFingerprint {
  hash: string;
  tool: string;
  argsKey: string;
}

export interface ExecutionContext {
  /** Whether this action was allowed to proceed */
  allowed: boolean;
  /** Reason if blocked */
  blockReason?: string;
  /** Number of times this exact action was recently repeated */
  repeatCount: number;
  /** Whether the action was deduplicated (skipped) */
  deduplicated: boolean;
  /** Recent action context for AI awareness */
  recentContext: {
    lastActions: Array<{ tool: string; ago: string }>;
    currentApp: string;
    screenHash: string;
    consecutiveRepeats: number;
  };
}

// ─── Configuration ───
const LOOP_THRESHOLD = 3;          // block after N repeats of same action on same screen
const LOOP_WINDOW_MS = 30_000;     // within this time window
const DEDUP_WINDOW_MS = 200;       // skip identical consecutive taps within this window

// ─── Fingerprinting ───

/**
 * Generate a deterministic fingerprint hash for a tool + args combination.
 */
export function getActionFingerprint(tool: string, args: Record<string, unknown>): ActionFingerprint {
  // Canonicalize args: sort keys, strip undefined values
  const canonical = Object.keys(args)
    .filter(k => args[k] !== undefined && k !== 'device_id')
    .sort()
    .map(k => `${k}=${JSON.stringify(args[k])}`)
    .join('|');

  const argsKey = `${tool}:${canonical}`;
  const hash = createHash('sha256').update(argsKey).digest('hex').substring(0, 12);

  return { hash, tool, argsKey };
}

// ─── Loop Detection ───

interface RecentAction {
  fingerprint: ActionFingerprint;
  timestamp: number;
  screenHash: string;
}

class ExecutionEngine {
  private recentActions: Map<string, RecentAction[]> = new Map(); // deviceId → recent actions
  private lastAction: Map<string, { fingerprint: string; timestamp: number }> = new Map();

  /**
   * Check if an action should be allowed, or if it's a loop/duplicate.
   */
  preExecutionCheck(
    tool: string,
    args: Record<string, unknown>,
    deviceId: string
  ): ExecutionContext {
    const fingerprint = getActionFingerprint(tool, args);
    const deviceState = stateTracker.getState(deviceId);
    const now = Date.now();

    // ─── Deduplication check ───
    const last = this.lastAction.get(deviceId);
    if (last && last.fingerprint === fingerprint.hash && (now - last.timestamp) < DEDUP_WINDOW_MS) {
      log.warn('Action deduplicated (identical action within dedup window)', {
        tool,
        fingerprint: fingerprint.hash,
        windowMs: DEDUP_WINDOW_MS,
      });

      return {
        allowed: false,
        blockReason: `Duplicate action skipped (same action within ${DEDUP_WINDOW_MS}ms)`,
        repeatCount: 1,
        deduplicated: true,
        recentContext: this.buildContext(deviceId),
      };
    }

    // ─── Loop detection ───
    const deviceRecent = this.recentActions.get(deviceId) || [];

    // Count how many times this exact fingerprint appears on the same screen hash within the window
    const recentMatches = deviceRecent.filter(
      a =>
        a.fingerprint.hash === fingerprint.hash &&
        a.screenHash === deviceState.screenHash &&
        (now - a.timestamp) < LOOP_WINDOW_MS
    );

    if (recentMatches.length >= LOOP_THRESHOLD) {
      log.error('Loop detected — blocking action', {
        tool,
        fingerprint: fingerprint.hash,
        repeatCount: recentMatches.length,
        screenHash: deviceState.screenHash,
        windowMs: LOOP_WINDOW_MS,
      });

      return {
        allowed: false,
        blockReason: `LOOP_DETECTED: Action "${tool}" repeated ${recentMatches.length} times on same screen (hash: ${deviceState.screenHash.substring(0, 8)}). The action is not having the expected effect. Try a different approach.`,
        repeatCount: recentMatches.length,
        deduplicated: false,
        recentContext: this.buildContext(deviceId),
      };
    }

    // ─── Allowed — record this action ───
    deviceRecent.push({
      fingerprint,
      timestamp: now,
      screenHash: deviceState.screenHash,
    });

    // Trim old entries
    const trimmed = deviceRecent.filter(a => (now - a.timestamp) < LOOP_WINDOW_MS * 2);
    this.recentActions.set(deviceId, trimmed);

    // Update last action
    this.lastAction.set(deviceId, { fingerprint: fingerprint.hash, timestamp: now });

    // Also track in state tracker
    stateTracker.trackAction(deviceId, tool, args);

    return {
      allowed: true,
      repeatCount: recentMatches.length,
      deduplicated: false,
      recentContext: this.buildContext(deviceId),
    };
  }

  /**
   * Record post-execution result for step reasoning.
   */
  postExecutionRecord(
    tool: string,
    deviceId: string,
    success: boolean,
    screenChanged: boolean
  ): void {
    log.info('Step completed', {
      tool,
      deviceId,
      success,
      screenChanged,
      reasoning: screenChanged
        ? 'Action had visible effect on screen'
        : 'Screen did not change — action may not have had intended effect',
    });
  }

  /**
   * Build recent context for AI awareness.
   */
  private buildContext(deviceId: string): ExecutionContext['recentContext'] {
    const state = stateTracker.getState(deviceId);
    const now = Date.now();

    // Count consecutive identical actions
    let consecutiveRepeats = 0;
    const actions = state.lastActions;
    if (actions.length >= 2) {
      const lastFp = this.actionKey(actions[actions.length - 1]);
      for (let i = actions.length - 2; i >= 0; i--) {
        if (this.actionKey(actions[i]) === lastFp) {
          consecutiveRepeats++;
        } else {
          break;
        }
      }
    }

    return {
      lastActions: state.lastActions.slice(-5).map(a => ({
        tool: a.tool,
        ago: `${Math.round((now - a.timestamp) / 1000)}s`,
      })),
      currentApp: state.currentApp,
      screenHash: state.screenHash,
      consecutiveRepeats,
    };
  }

  private actionKey(action: { tool: string; args: Record<string, unknown> }): string {
    return `${action.tool}:${JSON.stringify(action.args)}`;
  }

  /**
   * Reset engine state for a device.
   */
  resetDevice(deviceId: string): void {
    this.recentActions.delete(deviceId);
    this.lastAction.delete(deviceId);
  }

  /**
   * Is the engine detecting a loop pattern?
   */
  isLooping(deviceId: string): boolean {
    const state = stateTracker.getState(deviceId);
    const deviceRecent = this.recentActions.get(deviceId) || [];
    const now = Date.now();

    // Check if any fingerprint exceeds threshold on current screen
    const fingerCounts = new Map<string, number>();
    for (const action of deviceRecent) {
      if (
        action.screenHash === state.screenHash &&
        (now - action.timestamp) < LOOP_WINDOW_MS
      ) {
        const count = (fingerCounts.get(action.fingerprint.hash) || 0) + 1;
        fingerCounts.set(action.fingerprint.hash, count);
        if (count >= LOOP_THRESHOLD) return true;
      }
    }

    return false;
  }
}

// Singleton
export const executionEngine = new ExecutionEngine();
