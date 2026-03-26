// src/adb/adb-executor.ts — Safe ADB command execution via execa
import { execa, type ResultPromise } from 'execa';
import { createLogger } from '../utils/logger.js';
import { getConfig } from '../utils/config.js';
import { AdbError } from '../utils/errors.js';
import { withRetry } from '../utils/retry.js';

const log = createLogger('adb-executor');

export interface AdbResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * Execute an ADB command safely using argument arrays (never shell=true).
 *
 * @param args - ADB command arguments (e.g. ['devices'] or ['shell', 'input', 'tap', '100', '200'])
 * @param deviceId - Optional device serial for -s targeting
 * @param timeoutMs - Command timeout (defaults to config value)
 */
export async function adbExec(
  args: string[],
  deviceId?: string,
  timeoutMs?: number
): Promise<AdbResult> {
  const config = getConfig();
  const timeout = timeoutMs ?? config.commandTimeoutMs;

  // Build the full argument list
  const fullArgs: string[] = [];
  if (deviceId) {
    fullArgs.push('-s', deviceId);
  }
  fullArgs.push(...args);

  log.debug('Executing ADB command', { args: fullArgs, timeout });

  try {
    const result = await execa(config.adbPath, fullArgs, {
      timeout,
      reject: false,
      stripFinalNewline: true,
    });

    const adbResult: AdbResult = {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode ?? 0,
    };

    if (adbResult.exitCode !== 0) {
      log.warn('ADB command returned non-zero exit code', {
        args: fullArgs,
        exitCode: adbResult.exitCode,
        stderr: adbResult.stderr,
      });
    }

    return adbResult;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    log.error('ADB command execution failed', { args: fullArgs, error: message });
    throw new AdbError(`ADB command failed: ${message}`, { args: fullArgs });
  }
}

/**
 * Execute an ADB shell command.
 */
export async function adbShell(
  shellArgs: string[],
  deviceId?: string,
  timeoutMs?: number
): Promise<AdbResult> {
  return adbExec(['shell', ...shellArgs], deviceId, timeoutMs);
}

/**
 * Execute an ADB command with automatic retry.
 */
export async function adbExecWithRetry(
  args: string[],
  deviceId?: string,
  timeoutMs?: number,
  maxAttempts?: number
): Promise<AdbResult> {
  const config = getConfig();
  return withRetry(
    () => adbExec(args, deviceId, timeoutMs),
    {
      maxAttempts: maxAttempts ?? config.maxRetries,
      retryOn: (error) => {
        // Retry on transient ADB errors
        if (error instanceof AdbError) {
          const msg = error.message.toLowerCase();
          return msg.includes('device offline') ||
                 msg.includes('device not found') ||
                 msg.includes('no devices') ||
                 msg.includes('protocol fault');
        }
        return false;
      },
    }
  );
}

/**
 * Execute ADB exec-out (binary output, e.g. for screenshots).
 * Returns the raw Buffer.
 */
export async function adbExecOut(
  args: string[],
  deviceId?: string,
  timeoutMs?: number
): Promise<Buffer> {
  const config = getConfig();
  const timeout = timeoutMs ?? config.commandTimeoutMs;

  const fullArgs: string[] = [];
  if (deviceId) {
    fullArgs.push('-s', deviceId);
  }
  fullArgs.push('exec-out', ...args);

  log.debug('Executing ADB exec-out', { args: fullArgs });

  try {
    const result = await execa(config.adbPath, fullArgs, {
      timeout,
      encoding: 'buffer',
      reject: false,
    });

    if (result.exitCode !== 0) {
      throw new AdbError(`ADB exec-out failed with code ${result.exitCode}`, {
        stderr: result.stderr?.toString(),
      });
    }

    return Buffer.from(result.stdout);
  } catch (error: unknown) {
    if (error instanceof AdbError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new AdbError(`ADB exec-out failed: ${message}`, { args: fullArgs });
  }
}
