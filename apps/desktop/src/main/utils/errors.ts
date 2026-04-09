/**
 * Error handling utilities
 */

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = 'AppError';
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, code?: string) {
    super(message, code);
    this.name = 'DatabaseError';
  }
}

export class PDFGenerationError extends AppError {
  constructor(message: string, code?: string) {
    super(message, code);
    this.name = 'PDFGenerationError';
  }
}

export class FileOperationError extends AppError {
  constructor(message: string, code?: string) {
    super(message, code);
    this.name = 'FileOperationError';
  }
}

/**
 * Safely extract error message
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return 'Unknown error occurred';
}

/**
 * Create a safe error response for IPC handlers
 */
export function createErrorResponse(error: unknown): { success: false; error: string } {
  return {
    success: false,
    error: getErrorMessage(error),
  };
}
