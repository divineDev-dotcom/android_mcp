#!/usr/bin/env node
// src/mcp/server.ts — Main MCP server entry point
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createLogger } from '../utils/logger.js';
import { getConfig } from '../utils/config.js';

// Import tool registrations
import { registerDeviceTools } from '../controllers/device-tools.js';
import { registerInputTools } from '../controllers/input-tools.js';
import { registerAppTools } from '../controllers/app-tools.js';
import { registerFileTools } from '../controllers/file-tools.js';
import { registerUITools } from '../controllers/ui-tools.js';
import { registerVisionTools } from '../controllers/vision-tools.js';
import { registerAutomationTools } from '../controllers/automation-tools.js';
import { loadPlugins, registerPluginTools } from './plugin-loader.js';

const log = createLogger('server');

async function main(): Promise<void> {
  const config = getConfig();

  log.info('Starting Android MCP Server', {
    adbPath: config.adbPath,
    allowedDevices: config.allowedDevices,
    maxActionsPerMinute: config.maxActionsPerMinute,
    debug: config.debug,
  });

  // Create the MCP server
  const server = new McpServer({
    name: 'android-mcp',
    version: '1.0.0',
  });

  // Register all tool groups
  registerDeviceTools(server);
  registerInputTools(server);
  registerAppTools(server);
  registerFileTools(server);
  registerUITools(server);
  registerVisionTools(server);
  registerAutomationTools(server);
  registerPluginTools(server);

  log.info('All core tools registered');

  // Load plugins
  const pluginsDir = process.env.PLUGINS_DIR || './plugins';
  const pluginCount = await loadPlugins(server, pluginsDir);
  if (pluginCount > 0) {
    log.info(`Loaded ${pluginCount} plugin(s)`);
  }

  // Connect via stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  log.info('Android MCP Server is running on stdio');
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  log.info('Received SIGINT, shutting down...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  log.info('Received SIGTERM, shutting down...');
  process.exit(0);
});

process.on('uncaughtException', (error) => {
  log.error('Uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  log.error('Unhandled rejection', { reason: String(reason) });
  process.exit(1);
});

// Launch
main().catch((error) => {
  log.error('Fatal error starting server', { error: error instanceof Error ? error.message : String(error) });
  process.exit(1);
});
