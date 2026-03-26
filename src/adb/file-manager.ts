// src/adb/file-manager.ts — File system operations via ADB
import { adbExec, adbShell } from './adb-executor.js';
import { deviceManager } from './device-manager.js';
import { createLogger } from '../utils/logger.js';
import { validateDevicePath, validateLocalPath } from '../security/validator.js';

const log = createLogger('file-manager');

export interface FileEntry {
  name: string;
  type: 'file' | 'directory' | 'symlink' | 'unknown';
  permissions: string;
  size: number;
  date: string;
  time: string;
}

/**
 * List files in a directory on the device.
 */
export async function listFiles(remotePath: string, deviceId?: string): Promise<FileEntry[]> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  const validPath = validateDevicePath(remotePath);

  const result = await adbShell(['ls', '-la', validPath], resolved);

  const entries: FileEntry[] = [];
  const lines = result.stdout.split('\n').filter(l => l.trim());

  for (const line of lines) {
    // Skip the 'total' line
    if (line.startsWith('total ')) continue;

    // Parse ls -la output: drwxr-xr-x 2 root root 4096 2024-01-01 00:00 dirname
    const match = line.match(
      /^([a-z\-ldrwxsSt@+]+)\s+\d+\s+\S+\s+\S+\s+(\d+)\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})\s+(.+)$/
    );

    if (match) {
      const [, permissions, sizeStr, date, time, name] = match;

      let type: FileEntry['type'] = 'unknown';
      if (permissions.startsWith('d')) type = 'directory';
      else if (permissions.startsWith('l')) type = 'symlink';
      else if (permissions.startsWith('-')) type = 'file';

      entries.push({
        name: name.trim(),
        type,
        permissions,
        size: parseInt(sizeStr, 10),
        date,
        time,
      });
    }
  }

  log.info(`Listed ${entries.length} files`, { remotePath: validPath, deviceId: resolved });
  return entries;
}

/**
 * Pull a file from device to local machine.
 */
export async function pullFile(
  remotePath: string,
  localPath: string,
  deviceId?: string
): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  const validRemote = validateDevicePath(remotePath);
  validateLocalPath(localPath);

  const result = await adbExec(['pull', validRemote, localPath], resolved, 60000);

  log.info('File pulled', { remotePath: validRemote, localPath, deviceId: resolved });
  return `${result.stdout}\n${result.stderr}`.trim();
}

/**
 * Push a file from local machine to device.
 */
export async function pushFile(
  localPath: string,
  remotePath: string,
  deviceId?: string
): Promise<string> {
  const resolved = await deviceManager.resolveDeviceId(deviceId);
  validateLocalPath(localPath);
  const validRemote = validateDevicePath(remotePath);

  const result = await adbExec(['push', localPath, validRemote], resolved, 60000);

  log.info('File pushed', { localPath, remotePath: validRemote, deviceId: resolved });
  return `${result.stdout}\n${result.stderr}`.trim();
}
