// src/utils/config.ts — Central configuration management
import { readFileSync, existsSync } from 'fs';
import { join, resolve } from 'path';

export interface ServerConfig {
  /** Path to the adb binary. Defaults to 'adb' (expects it on PATH). */
  adbPath: string;

  /** Allowed device serial numbers. If empty, all devices are allowed. */
  allowedDevices: string[];

  /** Maximum actions per minute per device (rate limiting). */
  maxActionsPerMinute: number;

  /** Default command timeout in milliseconds. */
  commandTimeoutMs: number;

  /** Maximum retries for failed commands. */
  maxRetries: number;

  /** Enable debug mode (verbose logging). */
  debug: boolean;

  /** Screenshot output directory for saved captures. */
  screenshotDir: string;

  /** Macro/recording storage directory. */
  recordingsDir: string;

  /** Enable destructive operations (uninstall, factory reset, etc.). */
  allowDestructiveOps: boolean;
}

const DEFAULT_CONFIG: ServerConfig = {
  adbPath: 'adb',
  allowedDevices: [],
  maxActionsPerMinute: 120,
  commandTimeoutMs: 30000,
  maxRetries: 3,
  debug: false,
  screenshotDir: './screenshots',
  recordingsDir: './recordings',
  allowDestructiveOps: false,
};

function loadConfigFile(): Partial<ServerConfig> {
  const configPaths = [
    resolve(process.cwd(), 'android-mcp.config.json'),
    resolve(process.cwd(), '.android-mcp.json'),
  ];

  for (const configPath of configPaths) {
    if (existsSync(configPath)) {
      try {
        const raw = readFileSync(configPath, 'utf-8');
        return JSON.parse(raw) as Partial<ServerConfig>;
      } catch {
        // Ignore malformed config files
      }
    }
  }
  return {};
}

function loadEnvConfig(): Partial<ServerConfig> {
  const env: Partial<ServerConfig> = {};

  if (process.env.ADB_PATH) env.adbPath = process.env.ADB_PATH;
  if (process.env.ALLOWED_DEVICES) env.allowedDevices = process.env.ALLOWED_DEVICES.split(',').map(s => s.trim());
  if (process.env.MAX_ACTIONS_PER_MINUTE) env.maxActionsPerMinute = parseInt(process.env.MAX_ACTIONS_PER_MINUTE, 10);
  if (process.env.COMMAND_TIMEOUT_MS) env.commandTimeoutMs = parseInt(process.env.COMMAND_TIMEOUT_MS, 10);
  if (process.env.MAX_RETRIES) env.maxRetries = parseInt(process.env.MAX_RETRIES, 10);
  if (process.env.DEBUG === 'true' || process.env.DEBUG === '1') env.debug = true;
  if (process.env.SCREENSHOT_DIR) env.screenshotDir = process.env.SCREENSHOT_DIR;
  if (process.env.RECORDINGS_DIR) env.recordingsDir = process.env.RECORDINGS_DIR;
  if (process.env.ALLOW_DESTRUCTIVE_OPS === 'true') env.allowDestructiveOps = true;

  return env;
}

/** Load config from file, then override with env vars. */
export function loadConfig(): ServerConfig {
  const fileConfig = loadConfigFile();
  const envConfig = loadEnvConfig();

  return {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    ...envConfig,
  };
}

// Singleton config instance
let _config: ServerConfig | null = null;

export function getConfig(): ServerConfig {
  if (!_config) {
    _config = loadConfig();
  }
  return _config;
}

export function resetConfig(): void {
  _config = null;
}
