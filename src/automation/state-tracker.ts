// src/automation/state-tracker.ts — Track device state, app states, and screen history
import { createLogger } from '../utils/logger.js';
import { computeScreenHash } from '../vision/screen-diff.js';

const log = createLogger('state-tracker');

export interface DeviceState {
  deviceId: string;
  currentApp: string;
  screenHash: string;
  lastScreenTimestamp: number;
  screenHistory: Array<{ hash: string; timestamp: number; app: string }>;
  appStates: Map<string, AppState>;
  lastActions: Array<{ tool: string; timestamp: number; args: Record<string, unknown> }>;
}

export interface AppState {
  packageName: string;
  lastOpened: number;
  lastClosed?: number;
  visitCount: number;
  screenHashes: string[];
}

class StateTracker {
  private states: Map<string, DeviceState> = new Map();
  private maxHistorySize = 50;
  private maxActionHistory = 100;

  /**
   * Get or create state for a device.
   */
  getState(deviceId: string): DeviceState {
    let state = this.states.get(deviceId);
    if (!state) {
      state = {
        deviceId,
        currentApp: 'unknown',
        screenHash: '',
        lastScreenTimestamp: 0,
        screenHistory: [],
        appStates: new Map(),
        lastActions: [],
      };
      this.states.set(deviceId, state);
    }
    return state;
  }

  /**
   * Update the current screen state.
   */
  updateScreen(deviceId: string, screenBuffer: Buffer, currentApp?: string): void {
    const state = this.getState(deviceId);
    const hash = computeScreenHash(screenBuffer);

    state.screenHash = hash;
    state.lastScreenTimestamp = Date.now();

    if (currentApp) {
      state.currentApp = currentApp;
    }

    // Add to history
    state.screenHistory.push({
      hash,
      timestamp: Date.now(),
      app: state.currentApp,
    });

    // Trim history
    if (state.screenHistory.length > this.maxHistorySize) {
      state.screenHistory = state.screenHistory.slice(-this.maxHistorySize);
    }

    // Update app state
    if (currentApp) {
      this.trackAppVisit(deviceId, currentApp, hash);
    }
  }

  /**
   * Track an app visit.
   */
  trackAppVisit(deviceId: string, packageName: string, screenHash: string): void {
    const state = this.getState(deviceId);
    const existing = state.appStates.get(packageName);

    if (existing) {
      existing.lastOpened = Date.now();
      existing.visitCount++;
      if (!existing.screenHashes.includes(screenHash)) {
        existing.screenHashes.push(screenHash);
        if (existing.screenHashes.length > 20) {
          existing.screenHashes.shift();
        }
      }
    } else {
      state.appStates.set(packageName, {
        packageName,
        lastOpened: Date.now(),
        visitCount: 1,
        screenHashes: [screenHash],
      });
    }
  }

  /**
   * Record an action.
   */
  trackAction(deviceId: string, tool: string, args: Record<string, unknown>): void {
    const state = this.getState(deviceId);
    state.lastActions.push({
      tool,
      timestamp: Date.now(),
      args,
    });

    if (state.lastActions.length > this.maxActionHistory) {
      state.lastActions.shift();
    }
  }

  /**
   * Get a summary of the current device state (for AI context).
   */
  getStateSummary(deviceId: string): Record<string, unknown> {
    const state = this.getState(deviceId);

    return {
      currentApp: state.currentApp,
      screenHash: state.screenHash,
      lastScreenAge: state.lastScreenTimestamp
        ? `${Math.round((Date.now() - state.lastScreenTimestamp) / 1000)}s ago`
        : 'never',
      screenHistoryLength: state.screenHistory.length,
      recentActions: state.lastActions.slice(-5).map(a => ({
        tool: a.tool,
        ago: `${Math.round((Date.now() - a.timestamp) / 1000)}s`,
      })),
      knownApps: Array.from(state.appStates.values()).map(a => ({
        package: a.packageName,
        visits: a.visitCount,
      })),
    };
  }

  /**
   * Clear state for a device.
   */
  clearState(deviceId: string): void {
    this.states.delete(deviceId);
  }
}

// Singleton
export const stateTracker = new StateTracker();
