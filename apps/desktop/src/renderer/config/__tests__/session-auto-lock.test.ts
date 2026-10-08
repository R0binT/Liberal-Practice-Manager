import {
  readSessionIdleLockMinutes,
  SESSION_IDLE_LOCK_MINUTES_KEY,
  writeSessionIdleLockMinutes,
} from '../session-auto-lock';

describe('session-auto-lock', () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    const storage: Storage = {
      getItem: (key: string): string | null => (key in store ? store[key] : null),
      setItem: (key: string, value: string): void => {
        store[key] = value;
      },
      removeItem: (key: string): void => {
        delete store[key];
      },
      clear: (): void => {
        Object.keys(store).forEach(k => {
          delete store[k];
        });
      },
      key: (): string | null => null,
      length: 0,
    };
    global.localStorage = storage;
  });

  it('returns 0 when key is missing', () => {
    expect(readSessionIdleLockMinutes()).toBe(0);
  });

  it('round-trips allowed values', () => {
    writeSessionIdleLockMinutes(15);
    expect(readSessionIdleLockMinutes()).toBe(15);
    expect(store[SESSION_IDLE_LOCK_MINUTES_KEY]).toBe('15');
  });

  it('removes invalid stored value and returns 0', () => {
    store[SESSION_IDLE_LOCK_MINUTES_KEY] = 'not-a-number';
    expect(readSessionIdleLockMinutes()).toBe(0);
    expect(store[SESSION_IDLE_LOCK_MINUTES_KEY]).toBeUndefined();
  });

  it('removes disallowed minute value and returns 0', () => {
    store[SESSION_IDLE_LOCK_MINUTES_KEY] = '7';
    expect(readSessionIdleLockMinutes()).toBe(0);
    expect(store[SESSION_IDLE_LOCK_MINUTES_KEY]).toBeUndefined();
  });

  it('keeps a stored zero and dispatches a change event when window exists', () => {
    store[SESSION_IDLE_LOCK_MINUTES_KEY] = '0';
    expect(readSessionIdleLockMinutes()).toBe(0);
    const dispatchEvent = jest.fn();
    const previousWindow = global.window;
    global.window = { dispatchEvent } as unknown as Window & typeof globalThis;
    try {
      writeSessionIdleLockMinutes(30);
      expect(dispatchEvent).toHaveBeenCalledTimes(1);
      const event = dispatchEvent.mock.calls[0]?.[0] as CustomEvent;
      expect(event.type).toBe('session-auto-lock-pref-changed');
    } finally {
      if (previousWindow === undefined) {
        Reflect.deleteProperty(global, 'window');
      } else {
        global.window = previousWindow;
      }
    }
  });
});
