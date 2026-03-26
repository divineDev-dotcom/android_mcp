// src/utils/errors.ts — Custom error hierarchy

export class AndroidMcpError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(message: string, code: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AndroidMcpError';
    this.code = code;
    this.details = details;
  }
}

export class AdbError extends AndroidMcpError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'ADB_ERROR', details);
    this.name = 'AdbError';
  }
}

export class DeviceNotFoundError extends AndroidMcpError {
  constructor(deviceId?: string) {
    super(
      deviceId ? `Device not found: ${deviceId}` : 'No device connected',
      'DEVICE_NOT_FOUND',
      deviceId ? { deviceId } : undefined
    );
    this.name = 'DeviceNotFoundError';
  }
}

export class ElementNotFoundError extends AndroidMcpError {
  constructor(selector: string, selectorType: string) {
    super(
      `Element not found: ${selectorType}="${selector}"`,
      'ELEMENT_NOT_FOUND',
      { selector, selectorType }
    );
    this.name = 'ElementNotFoundError';
  }
}

export class TimeoutError extends AndroidMcpError {
  constructor(operation: string, timeoutMs: number) {
    super(
      `Operation timed out after ${timeoutMs}ms: ${operation}`,
      'TIMEOUT',
      { operation, timeoutMs }
    );
    this.name = 'TimeoutError';
  }
}

export class SecurityError extends AndroidMcpError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'SECURITY_ERROR', details);
    this.name = 'SecurityError';
  }
}

export class DeviceNotAllowedError extends AndroidMcpError {
  constructor(deviceId: string) {
    super(
      `Device not in allowlist: ${deviceId}`,
      'DEVICE_NOT_ALLOWED',
      { deviceId }
    );
    this.name = 'DeviceNotAllowedError';
  }
}

export class RateLimitError extends AndroidMcpError {
  constructor(deviceId: string) {
    super(
      `Rate limit exceeded for device: ${deviceId}`,
      'RATE_LIMIT_EXCEEDED',
      { deviceId }
    );
    this.name = 'RateLimitError';
  }
}
