// src/utils/metrics.ts — Performance and action tracking
import { createLogger } from './logger.js';

const log = createLogger('metrics');

interface ActionRecord {
  tool: string;
  deviceId: string;
  timestamp: number;
  durationMs: number;
  success: boolean;
  error?: string;
}

interface ToolMetrics {
  totalCalls: number;
  successCount: number;
  failureCount: number;
  totalDurationMs: number;
  avgDurationMs: number;
  lastCallTimestamp: number;
}

class MetricsCollector {
  private actionHistory: ActionRecord[] = [];
  private toolMetrics: Map<string, ToolMetrics> = new Map();
  private maxHistorySize = 10000;

  /**
   * Record an action execution
   */
  record(tool: string, deviceId: string, durationMs: number, success: boolean, error?: string): void {
    const record: ActionRecord = {
      tool,
      deviceId,
      timestamp: Date.now(),
      durationMs,
      success,
      error,
    };

    // Add to history (circular buffer)
    this.actionHistory.push(record);
    if (this.actionHistory.length > this.maxHistorySize) {
      this.actionHistory.shift();
    }

    // Update tool metrics
    const existing = this.toolMetrics.get(tool) || {
      totalCalls: 0,
      successCount: 0,
      failureCount: 0,
      totalDurationMs: 0,
      avgDurationMs: 0,
      lastCallTimestamp: 0,
    };

    existing.totalCalls++;
    if (success) existing.successCount++;
    else existing.failureCount++;
    existing.totalDurationMs += durationMs;
    existing.avgDurationMs = existing.totalDurationMs / existing.totalCalls;
    existing.lastCallTimestamp = record.timestamp;

    this.toolMetrics.set(tool, existing);

    log.debug('Action recorded', { tool, deviceId, durationMs, success });
  }

  /**
   * Wrap an async function to automatically measure and record its execution
   */
  async measure<T>(tool: string, deviceId: string, fn: () => Promise<T>): Promise<T> {
    const start = Date.now();
    try {
      const result = await fn();
      this.record(tool, deviceId, Date.now() - start, true);
      return result;
    } catch (error) {
      this.record(tool, deviceId, Date.now() - start, false, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  /**
   * Get metrics for all tools
   */
  getToolMetrics(): Record<string, ToolMetrics> {
    return Object.fromEntries(this.toolMetrics);
  }

  /**
   * Get recent action history
   */
  getHistory(limit: number = 100): ActionRecord[] {
    return this.actionHistory.slice(-limit);
  }

  /**
   * Get history filtered by device
   */
  getDeviceHistory(deviceId: string, limit: number = 100): ActionRecord[] {
    return this.actionHistory
      .filter(r => r.deviceId === deviceId)
      .slice(-limit);
  }

  /**
   * Clear all metrics
   */
  reset(): void {
    this.actionHistory = [];
    this.toolMetrics.clear();
  }
}

// Singleton
export const metrics = new MetricsCollector();
