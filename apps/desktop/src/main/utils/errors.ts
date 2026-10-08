/**
 * Error helpers for IPC boundaries.
 * Queries reject with a plain Error. Commands that already return
 * `{ success: false }` keep using `createErrorResponse`.
 */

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
 * Reject an IPC call with the error message only.
 */
export function rethrowIpcError(error: unknown): never {
  throw new Error(getErrorMessage(error));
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
