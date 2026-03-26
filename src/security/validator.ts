// src/security/validator.ts — Input sanitisation and validation
import { SecurityError } from '../utils/errors.js';

/** Characters that could be used for shell injection */
const SHELL_DANGEROUS = /[;&|`$(){}[\]<>!\\'"]/;

/** Valid Android package name pattern */
const PACKAGE_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

/** Valid ADB key event codes */
const VALID_KEYCODES = new Set([
  // Navigation
  'KEYCODE_HOME', 'KEYCODE_BACK', 'KEYCODE_MENU', 'KEYCODE_APP_SWITCH',
  'KEYCODE_DPAD_UP', 'KEYCODE_DPAD_DOWN', 'KEYCODE_DPAD_LEFT', 'KEYCODE_DPAD_RIGHT',
  'KEYCODE_DPAD_CENTER', 'KEYCODE_ENTER',
  // Media
  'KEYCODE_VOLUME_UP', 'KEYCODE_VOLUME_DOWN', 'KEYCODE_VOLUME_MUTE',
  'KEYCODE_MEDIA_PLAY', 'KEYCODE_MEDIA_PAUSE', 'KEYCODE_MEDIA_PLAY_PAUSE',
  'KEYCODE_MEDIA_NEXT', 'KEYCODE_MEDIA_PREVIOUS', 'KEYCODE_MEDIA_STOP',
  // Power
  'KEYCODE_POWER', 'KEYCODE_WAKEUP', 'KEYCODE_SLEEP',
  // Other
  'KEYCODE_TAB', 'KEYCODE_SPACE', 'KEYCODE_DEL', 'KEYCODE_FORWARD_DEL',
  'KEYCODE_ESCAPE', 'KEYCODE_SEARCH', 'KEYCODE_CAMERA',
  'KEYCODE_NOTIFICATION', 'KEYCODE_SETTINGS',
  'KEYCODE_PAGE_UP', 'KEYCODE_PAGE_DOWN',
  'KEYCODE_MOVE_HOME', 'KEYCODE_MOVE_END',
  // Numeric (direct codes)
  ...Array.from({ length: 300 }, (_, i) => String(i)),
]);

/**
 * Validate that a string is safe for use in ADB shell commands.
 * Blocks shell metacharacters to prevent injection.
 */
export function validateShellSafe(input: string, fieldName: string): string {
  if (SHELL_DANGEROUS.test(input)) {
    throw new SecurityError(
      `Input contains dangerous characters in field "${fieldName}": blocked for security`,
      { fieldName, input: input.substring(0, 50) }
    );
  }
  return input;
}

/**
 * Validate an Android package name.
 */
export function validatePackageName(pkg: string): string {
  if (!PACKAGE_PATTERN.test(pkg)) {
    throw new SecurityError(`Invalid package name: ${pkg}`, { package: pkg });
  }
  return pkg;
}

/**
 * Validate a keycode (accepts named keycodes and numeric codes).
 */
export function validateKeycode(keycode: string): string {
  const upper = keycode.toUpperCase();
  const withPrefix = upper.startsWith('KEYCODE_') ? upper : `KEYCODE_${upper}`;

  if (!VALID_KEYCODES.has(withPrefix) && !VALID_KEYCODES.has(keycode)) {
    throw new SecurityError(`Invalid keycode: ${keycode}`, { keycode });
  }
  return VALID_KEYCODES.has(keycode) ? keycode : withPrefix;
}

/**
 * Validate a device file path — must be absolute and not contain traversal attacks.
 */
export function validateDevicePath(path: string): string {
  if (!path.startsWith('/')) {
    throw new SecurityError(`Device path must be absolute: ${path}`, { path });
  }

  const normalized = path.replace(/\/+/g, '/');
  if (normalized.includes('/../') || normalized.endsWith('/..')) {
    throw new SecurityError(`Path traversal detected: ${path}`, { path });
  }

  return normalized;
}

/**
 * Validate a local file path — block traversal and dangerous patterns.
 */
export function validateLocalPath(path: string): string {
  if (path.includes('..')) {
    throw new SecurityError(`Path traversal detected in local path: ${path}`, { path });
  }
  return path;
}

/**
 * Validate coordinate values are within reasonable screen bounds.
 */
export function validateCoordinate(value: number, name: string, max: number = 10000): number {
  if (!Number.isFinite(value) || value < 0 || value > max) {
    throw new SecurityError(
      `Invalid coordinate ${name}: ${value} (must be 0-${max})`,
      { name, value, max }
    );
  }
  return Math.round(value);
}

/**
 * Sanitize text input for ADB's `input text` command.
 * ADB input text uses percent-encoding for special characters.
 */
export function sanitizeTextInput(text: string): string {
  // ADB `input text` handles spaces as %s
  return text
    .replace(/ /g, '%s')
    .replace(/&/g, '')
    .replace(/;/g, '')
    .replace(/\|/g, '')
    .replace(/`/g, '')
    .replace(/\$/g, '')
    .replace(/\(/g, '')
    .replace(/\)/g, '')
    .replace(/'/g, '')
    .replace(/"/g, '')
    .replace(/\\/g, '')
    .replace(/>/g, '')
    .replace(/</g, '');
}

/**
 * Validate a device serial number.
 */
export function validateDeviceId(deviceId: string): string {
  // Device IDs are alphanumeric with colons, dots, and dashes
  if (!/^[a-zA-Z0-9.:_\-]+$/.test(deviceId)) {
    throw new SecurityError(`Invalid device ID: ${deviceId}`, { deviceId });
  }
  return deviceId;
}
