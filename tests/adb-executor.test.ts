// tests/adb-executor.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock execa before importing the module
vi.mock('execa', () => ({
  execa: vi.fn(),
}));

// Mock config
vi.mock('../src/utils/config.js', () => ({
  getConfig: () => ({
    adbPath: 'adb',
    commandTimeoutMs: 30000,
    maxRetries: 3,
    allowedDevices: [],
    maxActionsPerMinute: 120,
    debug: false,
    screenshotDir: './screenshots',
    recordingsDir: './recordings',
    allowDestructiveOps: false,
  }),
}));

import { execa } from 'execa';

describe('ADB Executor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should build correct argument array without device ID', async () => {
    const mockExeca = execa as unknown as ReturnType<typeof vi.fn>;
    mockExeca.mockResolvedValue({
      stdout: 'success',
      stderr: '',
      exitCode: 0,
    });

    // Dynamic import to get fresh module with mocks
    const { adbExec } = await import('../src/adb/adb-executor.js');
    await adbExec(['devices']);

    expect(mockExeca).toHaveBeenCalledWith(
      'adb',
      ['devices'],
      expect.objectContaining({ timeout: 30000 })
    );
  });

  it('should prepend -s flag when device ID is provided', async () => {
    const mockExeca = execa as unknown as ReturnType<typeof vi.fn>;
    mockExeca.mockResolvedValue({
      stdout: 'success',
      stderr: '',
      exitCode: 0,
    });

    const { adbExec } = await import('../src/adb/adb-executor.js');
    await adbExec(['shell', 'input', 'tap', '100', '200'], 'emulator-5554');

    expect(mockExeca).toHaveBeenCalledWith(
      'adb',
      ['-s', 'emulator-5554', 'shell', 'input', 'tap', '100', '200'],
      expect.any(Object)
    );
  });

  it('should never pass arguments as a joined shell string', async () => {
    const mockExeca = execa as unknown as ReturnType<typeof vi.fn>;
    mockExeca.mockResolvedValue({
      stdout: 'ok',
      stderr: '',
      exitCode: 0,
    });

    const { adbExec } = await import('../src/adb/adb-executor.js');
    await adbExec(['shell', 'ls', '/sdcard']);

    // Verify args is always an array, never a string
    const call = mockExeca.mock.calls[0];
    expect(Array.isArray(call[1])).toBe(true);
    expect(typeof call[1]).not.toBe('string');
  });
});
