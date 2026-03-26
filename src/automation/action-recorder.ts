// src/automation/action-recorder.ts — Record and save action sequences
import { createLogger } from '../utils/logger.js';
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { getConfig } from '../utils/config.js';
import { v4 as uuidv4 } from 'uuid';

const log = createLogger('action-recorder');

export interface RecordedAction {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  timestamp: number;
  durationMs?: number;
  result?: unknown;
}

export interface Recording {
  id: string;
  name: string;
  deviceId: string;
  createdAt: number;
  actions: RecordedAction[];
  metadata: Record<string, unknown>;
}

class ActionRecorder {
  private activeRecordings: Map<string, Recording> = new Map();

  /**
   * Start a new recording session.
   */
  startRecording(name: string, deviceId: string): string {
    const id = uuidv4();
    const recording: Recording = {
      id,
      name,
      deviceId,
      createdAt: Date.now(),
      actions: [],
      metadata: {},
    };

    this.activeRecordings.set(id, recording);
    log.info('Recording started', { id, name, deviceId });
    return id;
  }

  /**
   * Record an action in an active recording.
   */
  recordAction(
    recordingId: string,
    tool: string,
    args: Record<string, unknown>,
    result?: unknown,
    durationMs?: number
  ): void {
    const recording = this.activeRecordings.get(recordingId);
    if (!recording) {
      log.warn('No active recording found', { recordingId });
      return;
    }

    recording.actions.push({
      id: uuidv4(),
      tool,
      args,
      timestamp: Date.now(),
      durationMs,
      result,
    });
  }

  /**
   * Stop a recording and save to disk.
   */
  stopRecording(recordingId: string): Recording {
    const recording = this.activeRecordings.get(recordingId);
    if (!recording) {
      throw new Error(`No active recording found: ${recordingId}`);
    }

    this.activeRecordings.delete(recordingId);

    // Save to disk
    const config = getConfig();
    const dir = config.recordingsDir;
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    const filename = `${recording.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${recording.id}.json`;
    const filepath = join(dir, filename);
    writeFileSync(filepath, JSON.stringify(recording, null, 2), 'utf-8');

    log.info('Recording saved', { id: recordingId, filepath, actionCount: recording.actions.length });
    return recording;
  }

  /**
   * Load a recording from disk.
   */
  loadRecording(filepath: string): Recording {
    const content = readFileSync(filepath, 'utf-8');
    return JSON.parse(content) as Recording;
  }

  /**
   * List saved recordings.
   */
  listRecordings(): Array<{ filename: string; name: string; id: string; actionCount: number }> {
    const config = getConfig();
    const dir = config.recordingsDir;

    if (!existsSync(dir)) return [];

    return readdirSync(dir)
      .filter(f => f.endsWith('.json'))
      .map(filename => {
        try {
          const content = readFileSync(join(dir, filename), 'utf-8');
          const recording = JSON.parse(content) as Recording;
          return {
            filename,
            name: recording.name,
            id: recording.id,
            actionCount: recording.actions.length,
          };
        } catch {
          return null;
        }
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }

  /**
   * Check if a recording is active.
   */
  isRecording(recordingId: string): boolean {
    return this.activeRecordings.has(recordingId);
  }

  /**
   * Get active recording IDs.
   */
  getActiveRecordings(): string[] {
    return Array.from(this.activeRecordings.keys());
  }
}

// Singleton
export const actionRecorder = new ActionRecorder();
