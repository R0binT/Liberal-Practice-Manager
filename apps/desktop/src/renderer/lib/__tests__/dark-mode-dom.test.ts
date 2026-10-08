import { applyDarkModeToDocument } from '../dark-mode-dom';

describe('applyDarkModeToDocument', () => {
  const add = jest.fn();
  const remove = jest.fn();
  const dispatchEvent = jest.fn();

  beforeEach(() => {
    global.document = {
      documentElement: { classList: { add, remove } },
    } as unknown as Document;
    global.window = { dispatchEvent } as unknown as Window & typeof globalThis;
  });

  afterEach(() => {
    Reflect.deleteProperty(global, 'document');
    Reflect.deleteProperty(global, 'window');
  });

  it('adds dark classes and announces the change', () => {
    applyDarkModeToDocument(true);
    expect(add).toHaveBeenCalledWith('dark-mode', 'dark');
    const event = dispatchEvent.mock.calls[0]?.[0] as CustomEvent<{ enabled: boolean }>;
    expect(event.type).toBe('dark-mode-changed');
    expect(event.detail).toEqual({ enabled: true });
  });

  it('removes dark classes and announces light mode', () => {
    applyDarkModeToDocument(false);
    expect(remove).toHaveBeenCalledWith('dark-mode', 'dark');
    const event = dispatchEvent.mock.calls[0]?.[0] as CustomEvent<{ enabled: boolean }>;
    expect(event.detail).toEqual({ enabled: false });
  });
});
