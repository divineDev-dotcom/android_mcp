// tests/metrics.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { metrics } from '../src/utils/metrics.js';

describe('Metrics', () => {
  beforeEach(() => {
    metrics.reset();
  });

  it('should record successful actions', () => {
    metrics.record('tap', 'device1', 50, true);
    metrics.record('tap', 'device1', 60, true);

    const toolMetrics = metrics.getToolMetrics();
    expect(toolMetrics['tap']).toBeDefined();
    expect(toolMetrics['tap'].totalCalls).toBe(2);
    expect(toolMetrics['tap'].successCount).toBe(2);
    expect(toolMetrics['tap'].failureCount).toBe(0);
    expect(toolMetrics['tap'].avgDurationMs).toBe(55);
  });

  it('should record failed actions', () => {
    metrics.record('swipe', 'device1', 100, false, 'Command timeout');

    const toolMetrics = metrics.getToolMetrics();
    expect(toolMetrics['swipe'].failureCount).toBe(1);
  });

  it('should track action history', () => {
    metrics.record('tap', 'device1', 50, true);
    metrics.record('swipe', 'device2', 100, true);

    const history = metrics.getHistory();
    expect(history).toHaveLength(2);

    const device1History = metrics.getDeviceHistory('device1');
    expect(device1History).toHaveLength(1);
    expect(device1History[0].tool).toBe('tap');
  });

  it('should measure async function execution', async () => {
    const result = await metrics.measure('test_tool', 'device1', async () => {
      return 'success';
    });

    expect(result).toBe('success');
    const toolMetrics = metrics.getToolMetrics();
    expect(toolMetrics['test_tool'].totalCalls).toBe(1);
    expect(toolMetrics['test_tool'].successCount).toBe(1);
  });

  it('should track failures from measured functions', async () => {
    await expect(
      metrics.measure('failing_tool', 'device1', async () => {
        throw new Error('Boom');
      })
    ).rejects.toThrow('Boom');

    const toolMetrics = metrics.getToolMetrics();
    expect(toolMetrics['failing_tool'].failureCount).toBe(1);
  });
});
