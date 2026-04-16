/**
 * Logger utility for consistent logging across the application
 */

import { isApplicationLockedError } from '../adapters/security/context';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  [key: string]: unknown;
}

/** Keys that contain PII and should be redacted from logs */
const PII_KEYS = new Set([
  'firstName',
  'first_name',
  'lastName',
  'last_name',
  'email',
  'phone',
  'socialSecurityNumber',
  'social_security_number',
  'address',
  'name',
  'dateOfBirth',
  'date_of_birth',
  'notes',
]);

class Logger {
  /**
   * Sanitize a context object by redacting PII fields.
   */
  private sanitize(context: LogContext): LogContext {
    const sanitized: LogContext = {};
    for (const [key, value] of Object.entries(context)) {
      if (PII_KEYS.has(key)) {
        sanitized[key] = '[REDACTED]';
      } else if (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        !(value instanceof Error)
      ) {
        sanitized[key] = this.sanitize(value as LogContext);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }

  private formatMessage(level: LogLevel, message: string, context?: LogContext): string {
    const timestamp = new Date().toISOString();
    const safeContext = context ? this.sanitize(context) : undefined;
    const contextStr = safeContext ? ` ${JSON.stringify(safeContext)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${message}${contextStr}`;
  }

  debug(message: string, context?: LogContext): void {
    if (process.env.NODE_ENV === 'development') {
      console.debug(this.formatMessage('debug', message, context));
    }
  }

  info(message: string, context?: LogContext): void {
    console.log(this.formatMessage('info', message, context));
  }

  warn(message: string, context?: LogContext): void {
    console.warn(this.formatMessage('warn', message, context));
  }

  error(message: string, error?: Error | unknown, context?: LogContext): void {
    if (isApplicationLockedError(error)) {
      this.debug(`${message} (application locked)`, context);
      return;
    }
    const errorContext = {
      ...context,
      error:
        error instanceof Error
          ? {
              message: error.message,
              stack: error.stack,
              name: error.name,
            }
          : String(error),
    };
    console.error(this.formatMessage('error', message, errorContext));
  }
}

export const logger = new Logger();
