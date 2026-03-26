// tests/state-tracker.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the screen-diff module
vi.mock('../src/vision/screen-diff.js', () => ({
  computeScreenHash: vi.fn().mockReturnValue('abc123'),
}));

import { stateTracker } from '../src/automation/state-tracker.js';

describe('StateTracker', () => {
  beforeEach(() => {
    stateTracker.clearState('test-device');
  });

  it('should create state for a new device', () => {
    const state = stateTracker.getState('test-device');
    expect(state.deviceId).toBe('test-device');
    expect(state.currentApp).toBe('unknown');
    expect(state.screenHistory).toHaveLength(0);
  });

  it('should track actions', () => {
    stateTracker.trackAction('test-device', 'tap', { x: 100, y: 200 });
    stateTracker.trackAction('test-device', 'swipe', { x1: 100, y1: 200, x2: 300, y2: 400 });

    const state = stateTracker.getState('test-device');
    expect(state.lastActions).toHaveLength(2);
    expect(state.lastActions[0].tool).toBe('tap');
    expect(state.lastActions[1].tool).toBe('swipe');
  });

  it('should update screen state', () => {
    const buffer = Buffer.from('fake-screenshot-data');
    stateTracker.updateScreen('test-device', buffer, 'com.example.app');

    const state = stateTracker.getState('test-device');
    expect(state.currentApp).toBe('com.example.app');
    expect(state.screenHash).toBe('abc123');
    expect(state.screenHistory).toHaveLength(1);
  });

  it('should track app visits', () => {
    stateTracker.trackAppVisit('test-device', 'com.example.app', 'hash1');
    stateTracker.trackAppVisit('test-device', 'com.example.app', 'hash2');

    const state = stateTracker.getState('test-device');
    const appState = state.appStates.get('com.example.app');
    expect(appState).toBeDefined();
    expect(appState!.visitCount).toBe(2);
    expect(appState!.screenHashes).toContain('hash1');
    expect(appState!.screenHashes).toContain('hash2');
  });

  it('should generate a state summary', () => {
    stateTracker.trackAction('test-device', 'tap', { x: 100, y: 200 });
    const buffer = Buffer.from('fake-data');
    stateTracker.updateScreen('test-device', buffer, 'com.example.app');

    const summary = stateTracker.getStateSummary('test-device');
    expect(summary.currentApp).toBe('com.example.app');
    expect(summary.screenHash).toBe('abc123');
    expect(Array.isArray(summary.recentActions)).toBe(true);
  });
});
