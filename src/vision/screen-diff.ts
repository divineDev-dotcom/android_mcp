// src/vision/screen-diff.ts — Compare screenshots to detect changes
import sharp from 'sharp';
import { createLogger } from '../utils/logger.js';
import { captureScreenshotBuffer } from './screenshot.js';
import { createHash } from 'crypto';

const log = createLogger('screen-diff');

export interface DiffResult {
  /** Percentage of pixels that changed (0-100) */
  changePercentage: number;
  /** Whether the screen has changed significantly */
  hasChanged: boolean;
  /** SHA256 hash of the current screen (for cache invalidation) */
  screenHash: string;
  /** Total number of pixels analyzed */
  totalPixels: number;
  /** Number of changed pixels */
  changedPixels: number;
}

/**
 * Compute a fast hash of a screenshot buffer.
 */
export function computeScreenHash(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex').substring(0, 16);
}

/**
 * Compare two screenshot buffers and return the diff metrics.
 * Uses raw pixel comparison for speed.
 */
export async function compareScreenshots(
  buffer1: Buffer,
  buffer2: Buffer,
  threshold: number = 5 // minimum change % to be considered "changed"
): Promise<DiffResult> {
  // Normalize both images to same size and raw format
  const size = { width: 360, height: 640 }; // Downscale for fast comparison

  const [raw1, raw2] = await Promise.all([
    sharp(buffer1)
      .resize(size.width, size.height, { fit: 'fill' })
      .raw()
      .toBuffer(),
    sharp(buffer2)
      .resize(size.width, size.height, { fit: 'fill' })
      .raw()
      .toBuffer(),
  ]);

  const totalPixels = size.width * size.height;
  let changedPixels = 0;

  // Compare pixel by pixel (each pixel = 3 bytes for RGB)
  const bytesPerPixel = 3;
  const pixelThreshold = 30; // Per-channel difference threshold

  for (let i = 0; i < totalPixels; i++) {
    const offset = i * bytesPerPixel;
    const dr = Math.abs(raw1[offset] - raw2[offset]);
    const dg = Math.abs(raw1[offset + 1] - raw2[offset + 1]);
    const db = Math.abs(raw1[offset + 2] - raw2[offset + 2]);

    if (dr > pixelThreshold || dg > pixelThreshold || db > pixelThreshold) {
      changedPixels++;
    }
  }

  const changePercentage = (changedPixels / totalPixels) * 100;
  const screenHash = computeScreenHash(buffer2);

  const result: DiffResult = {
    changePercentage: Math.round(changePercentage * 100) / 100,
    hasChanged: changePercentage >= threshold,
    screenHash,
    totalPixels,
    changedPixels,
  };

  log.debug('Screen diff computed', result);
  return result;
}

/**
 * Capture current screen and compare with a previous buffer.
 */
export async function diffWithCurrent(
  previousBuffer: Buffer,
  deviceId?: string,
  threshold?: number
): Promise<DiffResult & { currentBuffer: Buffer }> {
  const currentBuffer = await captureScreenshotBuffer(deviceId);
  const diff = await compareScreenshots(previousBuffer, currentBuffer, threshold);
  return { ...diff, currentBuffer };
}
