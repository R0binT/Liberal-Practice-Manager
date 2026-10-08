export type IpcSender = {
  isDestroyed: () => boolean;
  send: (channel: string, payload: unknown) => void;
};

export type IpcEvent = {
  readonly sender: IpcSender;
};

export type IpcHandler = (event: IpcEvent, ...args: readonly unknown[]) => unknown;

export type RegisteredHandler = {
  readonly channel: string;
  readonly handler: IpcHandler;
};

export const registeredHandlers: RegisteredHandler[] = [];

export const recordHandler = (channel: string, handler: IpcHandler): void => {
  registeredHandlers.push({ channel, handler });
};

export const handlerFor = (channel: string): IpcHandler => {
  const found = registeredHandlers.find(entry => entry.channel === channel);
  if (!found) {
    throw new Error(`Missing IPC handler for ${channel}`);
  }
  return found.handler;
};

export const defaultEvent: IpcEvent = {
  sender: {
    isDestroyed: () => false,
    send: () => undefined,
  },
};

export const invokeHandler = async (
  channel: string,
  ...args: readonly unknown[]
): Promise<unknown> => handlerFor(channel)(defaultEvent, ...args);

type LooseImpl = (...args: readonly unknown[]) => unknown;

export type LooseMock = {
  (...args: readonly unknown[]): unknown;
  mockReturnValue: (value: unknown) => LooseMock;
  mockReturnValueOnce: (value: unknown) => LooseMock;
  mockResolvedValue: (value: unknown) => LooseMock;
  mockResolvedValueOnce: (value: unknown) => LooseMock;
  mockRejectedValue: (value: unknown) => LooseMock;
  mockRejectedValueOnce: (value: unknown) => LooseMock;
  mockImplementation: (impl: LooseImpl) => LooseMock;
  mockImplementationOnce: (impl: LooseImpl) => LooseMock;
  mock: { readonly calls: unknown[][] };
};

export const mockedFn = (fn: unknown): LooseMock => fn as LooseMock;
