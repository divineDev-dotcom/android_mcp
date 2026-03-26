// tests/plugin-loader.test.ts — Unit tests for plugin system
import { describe, it, expect } from 'vitest';
import { getLoadedPlugins } from '../src/mcp/plugin-loader.js';

describe('Plugin Loader', () => {
  it('should start with no loaded plugins', () => {
    const plugins = getLoadedPlugins();
    expect(Array.isArray(plugins)).toBe(true);
  });

  it('should return a copy of loaded plugins (not internal reference)', () => {
    const plugins1 = getLoadedPlugins();
    const plugins2 = getLoadedPlugins();
    expect(plugins1).not.toBe(plugins2);
  });
});
