// src/vision/screenshot.ts — Screenshot capture and processing
import sharp from 'sharp';
import { adbExecOut } from '../adb/adb-executor.js';
import { deviceManager } from '../adb/device-manager.js';
import { createLogger } from '../utils/logger.js';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../utils/config.js';

const log = createLogger('screenshot');

export interface ScreenshotResult {
  /** Base64-encoded PNG image */
  base64: string;
  /** Image width in pixels */
  width: number;
  /** Image height in pixels */
  height: number;
  /** Timestamp of capture */
  timestamp: number;
  /** File path if saved to disk */
  savedPath?: string;
}

/**
 * Capture a screenshot from the device.
 */
export async function captureScreenshot(
  deviceId?: string,
  options?: { save?: boolean; resize?: { width: number; height: number } }
): Promise<ScreenshotResult> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  // Capture raw PNG via exec-out (faster than pull)
  const rawBuffer = await adbExecOut(['screencap', '-p'], resolved, 15000);

  if (!rawBuffer || rawBuffer.length < 100) {
    throw new Error('Screenshot capture returned empty or invalid data');
  }

  // Process with sharp
  let image = sharp(rawBuffer);
  const metadata = await image.metadata();
  const width = metadata.width || 0;
  const height = metadata.height || 0;

  // Optionally resize
  if (options?.resize) {
    image = image.resize(options.resize.width, options.resize.height, { fit: 'inside' });
  }

  const processedBuffer = await image.png({ quality: 80 }).toBuffer();
  const base64 = processedBuffer.toString('base64');

  const result: ScreenshotResult = {
    base64,
    width,
    height,
    timestamp: Date.now(),
  };

  // Optionally save to disk
  if (options?.save) {
    const config = getConfig();
    const dir = config.screenshotDir;
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const filename = `screenshot_${resolved}_${Date.now()}.png`;
    const filepath = join(dir, filename);
    writeFileSync(filepath, processedBuffer);
    result.savedPath = filepath;
    log.info('Screenshot saved', { filepath, deviceId: resolved });
  }

  log.info('Screenshot captured', { width, height, sizeKb: Math.round(processedBuffer.length / 1024), deviceId: resolved });
  return result;
}

/**
 * Capture a screenshot and return it as a raw Buffer (for diffing).
 */
export async function captureScreenshotBuffer(deviceId?: string): Promise<Buffer> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  const rawBuffer = await adbExecOut(['screencap', '-p'], resolved, 15000);
  return rawBuffer;
}
