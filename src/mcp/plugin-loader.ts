// src/mcp/plugin-loader.ts — Dynamic plugin system for extending MCP tools
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createLogger } from '../utils/logger.js';
import { adbExec, adbShell } from '../adb/adb-executor.js';
import { deviceManager } from '../adb/device-manager.js';
import { metrics } from '../utils/metrics.js';
import { stateTracker } from '../automation/state-tracker.js';
import { existsSync, readdirSync } from 'fs';
import { join, resolve } from 'path';
import { pathToFileURL } from 'url';

const log = createLogger('plugin-loader');

/**
 * Context object passed to each plugin's register() function.
 */
export interface PluginContext {
  adbExec: typeof adbExec;
  adbShell: typeof adbShell;
  deviceManager: typeof deviceManager;
  metrics: typeof metrics;
  stateTracker: typeof stateTracker;
  log: ReturnType<typeof createLogger>;
}

/**
 * Plugin interface — each plugin module must export this shape.
 */
export interface Plugin {
  name: string;
  version?: string;
  description?: string;
  register: (server: McpServer, context: PluginContext) => void | Promise<void>;
}

interface LoadedPlugin {
  name: string;
  version: string;
  description: string;
  filepath: string;
  loadedAt: number;
}

const loadedPlugins: LoadedPlugin[] = [];

/**
 * Load all plugins from the given directory.
 * Each plugin is a .js file that exports { name, register }.
 */
export async function loadPlugins(server: McpServer, pluginsDir: string): Promise<number> {
  const resolvedDir = resolve(pluginsDir);

  if (!existsSync(resolvedDir)) {
    log.info('No plugins directory found, skipping', { pluginsDir: resolvedDir });
    return 0;
  }

  const files = readdirSync(resolvedDir).filter(f => f.endsWith('.js'));

  if (files.length === 0) {
    log.info('No plugin files found', { pluginsDir: resolvedDir });
    return 0;
  }

  const context: PluginContext = {
    adbExec,
    adbShell,
    deviceManager,
    metrics,
    stateTracker,
    log: createLogger('plugin'),
  };

  let loadedCount = 0;

  for (const file of files) {
    const filepath = join(resolvedDir, file);
    try {
      log.info('Loading plugin', { file, filepath });

      // Use dynamic import with file:// URL for ESM compatibility
      const pluginUrl = pathToFileURL(filepath).href;
      const mod = await import(pluginUrl);

      const plugin: Plugin = mod.default || mod;

      if (!plugin.name || !plugin.register) {
        log.warn('Plugin missing required exports (name, register), skipping', { file });
        continue;
      }

      await plugin.register(server, context);

      loadedPlugins.push({
        name: plugin.name,
        version: plugin.version || '0.0.0',
        description: plugin.description || '',
        filepath,
        loadedAt: Date.now(),
      });

      loadedCount++;
      log.info('Plugin loaded successfully', { name: plugin.name, version: plugin.version });
    } catch (error) {
      log.error('Failed to load plugin', {
        file,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  log.info(`Loaded ${loadedCount}/${files.length} plugins`, { pluginsDir: resolvedDir });
  return loadedCount;
}

/**
 * Get list of loaded plugins.
 */
export function getLoadedPlugins(): LoadedPlugin[] {
  return [...loadedPlugins];
}

/**
 * Register the list_plugins MCP tool.
 */
export function registerPluginTools(server: McpServer): void {
  server.registerTool(
    'list_plugins',
    {
      description: 'List all loaded MCP server plugins and their versions.',
      inputSchema: {},
    },
    async () => {
      return {
        content: [{
          type: 'text' as const,
          text: JSON.stringify({
            success: true,
            plugins: loadedPlugins.map(p => ({
              name: p.name,
              version: p.version,
              description: p.description,
            })),
            totalLoaded: loadedPlugins.length,
          }, null, 2),
        }],
      };
    }
  );
}
