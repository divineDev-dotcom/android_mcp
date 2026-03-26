// src/adb/app-manager.ts — App lifecycle management via ADB
import { adbExec, adbShell } from './adb-executor.js';
import { deviceManager } from './device-manager.js';
import { createLogger } from '../utils/logger.js';
import { validatePackageName, validateLocalPath } from '../security/validator.js';
import { getConfig } from '../utils/config.js';
import { SecurityError } from '../utils/errors.js';

const log = createLogger('app-manager');

export interface AppInfo {
  packageName: string;
  versionName?: string;
  versionCode?: string;
  isSystemApp?: boolean;
}

/**
 * List installed packages.
 */
export async function listApps(deviceId?: string, includeSystem: boolean = false): Promise<AppInfo[]> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  const flag = includeSystem ? '' : '-3'; // -3 = third-party only
  const args = flag ? ['pm', 'list', 'packages', flag] : ['pm', 'list', 'packages'];
  const result = await adbShell(args, resolved);

  const apps: AppInfo[] = result.stdout
    .split('\n')
    .filter(line => line.startsWith('package:'))
    .map(line => ({
      packageName: line.replace('package:', '').trim(),
    }));

  log.info(`Listed ${apps.length} apps`, { deviceId: resolved, includeSystem });
  return apps;
}

/**
 * Launch an app by package name.
 */
export async function openApp(packageName: string, deviceId?: string): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  validatePackageName(packageName);

  // Use monkey to launch the app (works even without knowing the main activity)
  await adbShell([
    'monkey', '-p', packageName,
    '-c', 'android.intent.category.LAUNCHER',
    '1',
  ], resolved);

  deviceManager.touchSession(resolved);
  log.info('App opened', { packageName, deviceId: resolved });
  return packageName;
}

/**
 * Force-stop an app.
 */
export async function closeApp(packageName: string, deviceId?: string): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  validatePackageName(packageName);

  await adbShell(['am', 'force-stop', packageName], resolved);

  deviceManager.touchSession(resolved);
  log.info('App closed', { packageName, deviceId: resolved });
  return packageName;
}

/**
 * Install an APK from a local file path.
 */
export async function installApk(localPath: string, deviceId?: string): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  validateLocalPath(localPath);

  const result = await adbExec(['install', '-r', localPath], resolved, 120000);

  if (result.stdout.includes('Success')) {
    log.info('APK installed', { localPath, deviceId: resolved });
    return `Successfully installed: ${localPath}`;
  }

  throw new Error(`APK installation failed: ${result.stdout} ${result.stderr}`);
}

/**
 * Uninstall an app. Requires allowDestructiveOps config.
 */
export async function uninstallApp(packageName: string, deviceId?: string): Promise<string> {
  const config = getConfig();
  if (!config.allowDestructiveOps) {
    throw new SecurityError(
      'Uninstall is a destructive operation. Set allowDestructiveOps=true in config to enable.',
      { packageName }
    );
  }

  const resolved = await deviceManager.resolveDeviceId(deviceId);
  validatePackageName(packageName);

  const result = await adbShell(['pm', 'uninstall', packageName], resolved);

  if (result.stdout.includes('Success')) {
    log.info('App uninstalled', { packageName, deviceId: resolved });
    return `Successfully uninstalled: ${packageName}`;
  }

  throw new Error(`Uninstall failed: ${result.stdout} ${result.stderr}`);
}

/**
 * Get current foreground app package name.
 */
export async function getCurrentApp(deviceId?: string): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);

  const result = await adbShell([
    'dumpsys', 'window', 'displays', '|', 'grep', '-E', 'mCurrentFocus|mFocusedApp',
  ], resolved);

  // Parse the package name from output like: mCurrentFocus=Window{... com.example.app/...}
  const match = result.stdout.match(/([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)+)\//);
  return match ? match[1] : 'unknown';
}
