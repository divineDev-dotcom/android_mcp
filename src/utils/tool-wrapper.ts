// src/utils/tool-wrapper.ts — Unified error handling wrapper for all MCP tool handlers
import { createLogger } from './logger.js';

const log = createLogger('tool-wrapper');

export interface McpToolResponse {
  content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>;
}

/**
 * Wrap an MCP tool handler function with standardized error catching.
 * Ensures every tool returns a structured JSON response even on failure.
 */
export async function safeToolHandler<T extends McpToolResponse>(
  toolName: string,
  fn: () => Promise<T>
): Promise<T> {
  try {
    return await fn();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    const code = (error as Record<string, unknown>)?.code || 'UNKNOWN_ERROR';
    const name = error instanceof Error ? error.constructor.name : 'Error';

    log.error(`Tool "${toolName}" failed`, { error: message, code, errorType: name });

    return {
      content: [{
        type: 'text' as const,
        text: JSON.stringify({
          success: false,
          error: message,
          errorType: name,
          code,
        }, null, 2),
      }],
    } as T;
  }
}
