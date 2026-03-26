// tests/security-validator.test.ts
import { describe, it, expect } from 'vitest';
import {
  validateShellSafe,
  validatePackageName,
  validateKeycode,
  validateDevicePath,
  validateCoordinate,
  sanitizeTextInput,
  validateDeviceId,
} from '../src/security/validator.js';

describe('Security Validator', () => {
  describe('validateShellSafe', () => {
    it('should allow safe strings', () => {
      expect(validateShellSafe('hello world', 'test')).toBe('hello world');
      expect(validateShellSafe('simple-text_123', 'test')).toBe('simple-text_123');
    });

    it('should block shell metacharacters', () => {
      expect(() => validateShellSafe('text; rm -rf /', 'test')).toThrow('dangerous characters');
      expect(() => validateShellSafe('text | cat /etc/passwd', 'test')).toThrow('dangerous characters');
      expect(() => validateShellSafe('$(whoami)', 'test')).toThrow('dangerous characters');
      expect(() => validateShellSafe('`id`', 'test')).toThrow('dangerous characters');
      expect(() => validateShellSafe('a & b', 'test')).toThrow('dangerous characters');
    });
  });

  describe('validatePackageName', () => {
    it('should accept valid package names', () => {
      expect(validatePackageName('com.example.app')).toBe('com.example.app');
      expect(validatePackageName('com.google.android.youtube')).toBe('com.google.android.youtube');
      expect(validatePackageName('org.mozilla.firefox')).toBe('org.mozilla.firefox');
    });

    it('should reject invalid package names', () => {
      expect(() => validatePackageName('singleword')).toThrow();
      expect(() => validatePackageName('.starts.with.dot')).toThrow();
      expect(() => validatePackageName('com.example..double')).toThrow();
      expect(() => validatePackageName('com.example.app; rm -rf /')).toThrow();
    });
  });

  describe('validateKeycode', () => {
    it('should accept valid keycodes', () => {
      expect(validateKeycode('HOME')).toBe('KEYCODE_HOME');
      expect(validateKeycode('KEYCODE_BACK')).toBe('KEYCODE_BACK');
      expect(validateKeycode('ENTER')).toBe('KEYCODE_ENTER');
      expect(validateKeycode('3')).toBe('3'); // Numeric code for HOME
    });

    it('should reject invalid keycodes', () => {
      expect(() => validateKeycode('INVALID_KEY')).toThrow();
      expect(() => validateKeycode('DROP_TABLE')).toThrow();
    });
  });

  describe('validateDevicePath', () => {
    it('should accept valid absolute paths', () => {
      expect(validateDevicePath('/sdcard/Download')).toBe('/sdcard/Download');
      expect(validateDevicePath('/data/local/tmp')).toBe('/data/local/tmp');
    });

    it('should reject relative paths', () => {
      expect(() => validateDevicePath('sdcard/file')).toThrow();
    });

    it('should reject path traversal', () => {
      expect(() => validateDevicePath('/sdcard/../etc/passwd')).toThrow();
      expect(() => validateDevicePath('/sdcard/..')).toThrow();
    });
  });

  describe('validateCoordinate', () => {
    it('should accept valid coordinates', () => {
      expect(validateCoordinate(0, 'x')).toBe(0);
      expect(validateCoordinate(540, 'x')).toBe(540);
      expect(validateCoordinate(1920, 'y')).toBe(1920);
    });

    it('should reject out-of-range coordinates', () => {
      expect(() => validateCoordinate(-1, 'x')).toThrow();
      expect(() => validateCoordinate(20000, 'x')).toThrow();
      expect(() => validateCoordinate(NaN, 'x')).toThrow();
      expect(() => validateCoordinate(Infinity, 'x')).toThrow();
    });

    it('should round coordinates to integers', () => {
      expect(validateCoordinate(100.7, 'x')).toBe(101);
      expect(validateCoordinate(200.3, 'y')).toBe(200);
    });
  });

  describe('sanitizeTextInput', () => {
    it('should replace spaces with %s', () => {
      expect(sanitizeTextInput('hello world')).toBe('hello%sworld');
    });

    it('should strip dangerous characters', () => {
      const sanitized = sanitizeTextInput('safe text; rm -rf /');
      expect(sanitized).not.toContain(';');
      expect(sanitized).not.toContain('|');
    });
  });

  describe('validateDeviceId', () => {
    it('should accept valid device IDs', () => {
      expect(validateDeviceId('emulator-5554')).toBe('emulator-5554');
      expect(validateDeviceId('192.168.1.100:5555')).toBe('192.168.1.100:5555');
      expect(validateDeviceId('R5CT90ABCDE')).toBe('R5CT90ABCDE');
    });

    it('should reject invalid device IDs', () => {
      expect(() => validateDeviceId('device; rm -rf /')).toThrow();
      expect(() => validateDeviceId('$(whoami)')).toThrow();
    });
  });
});
