// src/adb/input-controller.ts — Touch, swipe, key, and text input via ADB
import { adbShell } from './adb-executor.js';
import { deviceManager } from './device-manager.js';
import { createLogger } from '../utils/logger.js';
import { validateCoordinate, sanitizeTextInput, validateKeycode } from '../security/validator.js';

const log = createLogger('input-controller');

/**
 * Normalize coordinates from a reference (0-1 float) resolution to actual device pixels.
 * If coordinates are > 1, they are treated as absolute pixel values.
 */
async function normalizeCoordinates(
  x: number,
  y: number,
  deviceId: string
): Promise<{ x: number; y: number }> {
  // If coordinates are already in pixel range (> 1), use them directly
  if (x > 1 || y > 1) {
    return { x: Math.round(x), y: Math.round(y) };
  }

  // Normalize from 0-1 range to actual screen pixels
  const { width, height } = await deviceManager.getScreenSize(deviceId);
  return {
    x: Math.round(x * width),
    y: Math.round(y * height),
  };
}

/**
 * Tap at coordinates.
 */
export async function tap(x: number, y: number, deviceId?: string): Promise<{ x: number; y: number }> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  deviceManager.checkRateLimit(resolved);

  const coords = await normalizeCoordinates(x, y, resolved);
  validateCoordinate(coords.x, 'x');
  validateCoordinate(coords.y, 'y');

  await adbShell(['input', 'tap', String(coords.x), String(coords.y)], resolved);
  deviceManager.touchSession(resolved);

  log.info('Tap performed', { x: coords.x, y: coords.y, deviceId: resolved });
  return coords;
}

/**
 * Swipe from one point to another.
 */
export async function swipe(
  x1: number, y1: number,
  x2: number, y2: number,
  durationMs: number = 300,
  deviceId?: string
): Promise<{ from: { x: number; y: number }; to: { x: number; y: number } }> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  deviceManager.checkRateLimit(resolved);

  const from = await normalizeCoordinates(x1, y1, resolved);
  const to = await normalizeCoordinates(x2, y2, resolved);

  validateCoordinate(from.x, 'x1');
  validateCoordinate(from.y, 'y1');
  validateCoordinate(to.x, 'x2');
  validateCoordinate(to.y, 'y2');

  await adbShell([
    'input', 'swipe',
    String(from.x), String(from.y),
    String(to.x), String(to.y),
    String(Math.round(durationMs)),
  ], resolved);

  deviceManager.touchSession(resolved);
  log.info('Swipe performed', { from, to, durationMs, deviceId: resolved });
  return { from, to };
}

/**
 * Long press at coordinates (implemented as a zero-distance swipe with long duration).
 */
export async function longPress(
  x: number, y: number,
  durationMs: number = 1000,
  deviceId?: string
): Promise<{ x: number; y: number }> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  deviceManager.checkRateLimit(resolved);

  const coords = await normalizeCoordinates(x, y, resolved);
  validateCoordinate(coords.x, 'x');
  validateCoordinate(coords.y, 'y');

  // Long press = swipe to same point with long duration
  await adbShell([
    'input', 'swipe',
    String(coords.x), String(coords.y),
    String(coords.x), String(coords.y),
    String(Math.round(durationMs)),
  ], resolved);

  deviceManager.touchSession(resolved);
  log.info('Long press performed', { x: coords.x, y: coords.y, durationMs, deviceId: resolved });
  return coords;
}

/**
 * Double tap at coordinates.
 */
export async function doubleTap(x: number, y: number, deviceId?: string): Promise<{ x: number; y: number }> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  deviceManager.checkRateLimit(resolved);

  const coords = await normalizeCoordinates(x, y, resolved);
  validateCoordinate(coords.x, 'x');
  validateCoordinate(coords.y, 'y');

  // Two rapid taps
  await adbShell(['input', 'tap', String(coords.x), String(coords.y)], resolved);
  await new Promise(resolve => setTimeout(resolve, 50));
  await adbShell(['input', 'tap', String(coords.x), String(coords.y)], resolved);

  deviceManager.touchSession(resolved);
  log.info('Double tap performed', { x: coords.x, y: coords.y, deviceId: resolved });
  return coords;
}

/**
 * Input text on the currently focused element.
 */
export async function inputText(text: string, deviceId?: string): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  deviceManager.checkRateLimit(resolved);

  const sanitized = sanitizeTextInput(text);
  await adbShell(['input', 'text', sanitized], resolved);

  deviceManager.touchSession(resolved);
  log.info('Text input performed', { textLength: text.length, deviceId: resolved });
  return text;
}

/**
 * Press a key by keycode.
 */
export async function pressKey(keycode: string, deviceId?: string): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  deviceManager.checkRateLimit(resolved);

  const validatedKeycode = validateKeycode(keycode);
  await adbShell(['input', 'keyevent', validatedKeycode], resolved);

  deviceManager.touchSession(resolved);
  log.info('Key press performed', { keycode: validatedKeycode, deviceId: resolved });
  return validatedKeycode;
}
