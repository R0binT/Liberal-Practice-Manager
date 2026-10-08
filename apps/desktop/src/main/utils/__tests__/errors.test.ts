import { createErrorResponse, getErrorMessage, rethrowIpcError } from '../errors';

describe('getErrorMessage', () => {
  it('reads an Error message', () => {
    expect(getErrorMessage(new Error('broken'))).toBe('broken');
  });

  it('returns a string error as-is', () => {
    expect(getErrorMessage('plain')).toBe('plain');
  });

  it('falls back for other values', () => {
    expect(getErrorMessage(undefined)).toBe('Unknown error occurred');
    expect(getErrorMessage(null)).toBe('Unknown error occurred');
    expect(getErrorMessage(12)).toBe('Unknown error occurred');
    expect(getErrorMessage({ message: 'nope' })).toBe('Unknown error occurred');
  });
});

describe('rethrowIpcError', () => {
  it('throws a plain Error with the extracted message', () => {
    expect(() => rethrowIpcError(new Error('ipc failed'))).toThrow('ipc failed');
    expect(() => rethrowIpcError('text')).toThrow('text');
    try {
      rethrowIpcError({ reason: 'object' });
      throw new Error('expected throw');
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe('Unknown error occurred');
    }
  });
});

describe('createErrorResponse', () => {
  it('returns a failed command payload', () => {
    expect(createErrorResponse(new Error('nope'))).toEqual({
      success: false,
      error: 'nope',
    });
    expect(createErrorResponse(1)).toEqual({
      success: false,
      error: 'Unknown error occurred',
    });
  });
});
