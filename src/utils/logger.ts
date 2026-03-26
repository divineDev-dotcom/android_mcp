// src/utils/logger.ts — Structured JSON logging with Winston
import winston from 'winston';

const LOG_LEVEL = process.env.LOG_LEVEL || 'info';
const LOG_FORMAT = process.env.LOG_FORMAT || 'json';

const formats = [
  winston.format.timestamp({ format: 'ISO' }),
  winston.format.errors({ stack: true }),
];

if (LOG_FORMAT === 'json') {
  formats.push(winston.format.json());
} else {
  formats.push(
    winston.format.colorize(),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
      return `${timestamp} [${level}] ${message}${metaStr}`;
    })
  );
}

export const logger = winston.createLogger({
  level: LOG_LEVEL,
  format: winston.format.combine(...formats),
  defaultMeta: { service: 'android-mcp' },
  transports: [
    new winston.transports.Stream({ stream: process.stderr }),
  ],
});

/**
 * Create a child logger with additional context
 */
export function createLogger(module: string) {
  return logger.child({ module });
}
