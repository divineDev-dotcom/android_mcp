// src/adb/device-manager.ts — Device discovery, sessions, and info
import { adbExec, adbShell } from './adb-executor.js';
import { createLogger } from '../utils/logger.js';
import { getConfig } from '../utils/config.js';
import { DeviceNotFoundError, DeviceNotAllowedError } from '../utils/errors.js';
import { validateDeviceId } from '../security/validator.js';
import { rateLimiter } from '../security/rate-limiter.js';

const log = createLogger('device-manager');

export interface DeviceInfo {
  id: string;
  status: string;
  model?: string;
  androidVersion?: string;
  sdkVersion?: string;
  screenWidth?: number;
  screenHeight?: number;
  brand?: string;
  manufacturer?: string;
}

export interface DeviceSession {
  deviceId: string;
  connectedAt: number;
  lastActionAt: number;
  screenWidth: number;
  screenHeight: number;
}

class DeviceManager {
  private sessions: Map<string, DeviceSession> = new Map();

  /**
   * List all connected devices.
   */
  async listDevices(): Promise<DeviceInfo[]> {
    const result = await adbExec(['devices', '-l']);
    const lines = result.stdout.split('\n').filter(l => l.trim() && !l.startsWith('List'));

    const devices: DeviceInfo[] = [];
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 2) {
        const id = parts[0];
        const status = parts[1];

        // Parse device properties from -l output
        const props: Record<string, string> = {};
        for (const part of parts.slice(2)) {
          const [key, value] = part.split(':');
          if (key && value) props[key] = value;
        }

        devices.push({
          id,
          status,
          model: props['model'],
        });
      }
    }

    return devices;
  }

  /**
   * Get detailed info for a specific device.
   */
  async getDeviceInfo(deviceId?: string): Promise<DeviceInfo> {
    const resolvedId = await this.resolveDeviceId(deviceId);

    const [modelResult, versionResult, sdkResult, sizeResult, brandResult, mfgResult] = await Promise.all([
      adbShell(['getprop', 'ro.product.model'], resolvedId),
      adbShell(['getprop', 'ro.build.version.release'], resolvedId),
      adbShell(['getprop', 'ro.build.version.sdk'], resolvedId),
      adbShell(['wm', 'size'], resolvedId),
      adbShell(['getprop', 'ro.product.brand'], resolvedId),
      adbShell(['getprop', 'ro.product.manufacturer'], resolvedId),
    ]);

    // Parse screen size: "Physical size: 1080x1920"
    const sizeMatch = sizeResult.stdout.match(/(\d+)x(\d+)/);
    const screenWidth = sizeMatch ? parseInt(sizeMatch[1], 10) : undefined;
    const screenHeight = sizeMatch ? parseInt(sizeMatch[2], 10) : undefined;

    const info: DeviceInfo = {
      id: resolvedId,
      status: 'device',
      model: modelResult.stdout.trim(),
      androidVersion: versionResult.stdout.trim(),
      sdkVersion: sdkResult.stdout.trim(),
      screenWidth,
      screenHeight,
      brand: brandResult.stdout.trim(),
      manufacturer: mfgResult.stdout.trim(),
    };

    // Cache screen size in session
    if (screenWidth && screenHeight) {
      this.updateSession(resolvedId, screenWidth, screenHeight);
    }

    return info;
  }

  /**
   * Get screen size for a device.
   */
  async getScreenSize(deviceId?: string): Promise<{ width: number; height: number }> {
    const resolvedId = await this.resolveDeviceId(deviceId);

    // Check cached session first
    const session = this.sessions.get(resolvedId);
    if (session && session.screenWidth > 0 && session.screenHeight > 0) {
      return { width: session.screenWidth, height: session.screenHeight };
    }

    const result = await adbShell(['wm', 'size'], resolvedId);
    const match = result.stdout.match(/(\d+)x(\d+)/);

    if (!match) {
      throw new Error(`Failed to parse screen size from: ${result.stdout}`);
    }

    const width = parseInt(match[1], 10);
    const height = parseInt(match[2], 10);

    this.updateSession(resolvedId, width, height);

    return { width, height };
  }

  /**
   * Resolve a device ID: if no ID provided, use the single connected device.
   * Validates against the allowlist.
   */
  async resolveDeviceId(deviceId?: string): Promise<string> {
    if (deviceId) {
      validateDeviceId(deviceId);
      this.checkAllowlist(deviceId);
      return deviceId;
    }

    const devices = await this.listDevices();
    const connected = devices.filter(d => d.status === 'device');

    if (connected.length === 0) {
      throw new DeviceNotFoundError();
    }

    if (connected.length > 1) {
      throw new Error(
        `Multiple devices connected (${connected.map(d => d.id).join(', ')}). Please specify device_id.`
      );
    }

    const id = connected[0].id;
    this.checkAllowlist(id);
    return id;
  }

  /**
   * Check rate limit for a device action.
   */
  checkRateLimit(deviceId: string): void {
    rateLimiter.consume(deviceId);
  }

  /**
   * Get session for a device.
   */
  getSession(deviceId: string): DeviceSession | undefined {
    return this.sessions.get(deviceId);
  }

  /**
   * Touch the session (update lastActionAt).
   */
  touchSession(deviceId: string): void {
    const session = this.sessions.get(deviceId);
    if (session) {
      session.lastActionAt = Date.now();
    }
  }

  private checkAllowlist(deviceId: string): void {
    const config = getConfig();
    if (config.allowedDevices.length > 0 && !config.allowedDevices.includes(deviceId)) {
      throw new DeviceNotAllowedError(deviceId);
    }
  }

  private updateSession(deviceId: string, screenWidth: number, screenHeight: number): void {
    const existing = this.sessions.get(deviceId);
    if (existing) {
      existing.screenWidth = screenWidth;
      existing.screenHeight = screenHeight;
      existing.lastActionAt = Date.now();
    } else {
      this.sessions.set(deviceId, {
        deviceId,
        connectedAt: Date.now(),
        lastActionAt: Date.now(),
        screenWidth,
        screenHeight,
      });
    }
  }
}

// Singleton
export const deviceManager = new DeviceManager();
