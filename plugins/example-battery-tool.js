// plugins/example-battery-tool.js
// Example plugin — adds a `get_battery_info` tool to the MCP server.
// Drop this file into the `plugins/` directory to auto-load on startup.

export const name = 'battery-info';
export const version = '1.0.0';
export const description = 'Adds a get_battery_info tool that reads battery status from the device.';

export function register(server, context) {
  server.registerTool(
    'get_battery_info',
    {
      description: 'Get detailed battery information from the Android device including level, status, temperature, and power source.',
      inputSchema: {
        device_id: { type: 'string', description: 'Device serial number' },
      },
    },
    async ({ device_id }) => {
      const result = await context.adbShell(['dumpsys', 'battery'], device_id);

      // Parse the dumpsys battery output
      const lines = result.stdout.split('\n');
      const battery = {};

      for (const line of lines) {
        const match = line.trim().match(/^(.+?):\s*(.+)$/);
        if (match) {
          const key = match[1].trim().toLowerCase().replace(/\s+/g, '_');
          const value = match[2].trim();
          battery[key] = isNaN(value) ? value : Number(value);
        }
      }

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({ success: true, battery }, null, 2),
        }],
      };
    }
  );

  context.log.info('Battery info plugin registered');
}
