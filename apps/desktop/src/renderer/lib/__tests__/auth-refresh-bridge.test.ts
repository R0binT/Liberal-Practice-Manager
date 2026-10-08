import { setAuthRefreshImpl, triggerAuthRefresh } from '../auth-refresh-bridge';

describe('auth-refresh-bridge', () => {
  afterEach(() => {
    setAuthRefreshImpl(null);
  });

  it('does nothing until an implementation is registered', async () => {
    await expect(triggerAuthRefresh()).resolves.toBeUndefined();
  });

  it('awaits the registered refresh and ignores a later null', async () => {
    const refresh = jest.fn(async () => undefined);
    setAuthRefreshImpl(refresh);
    await triggerAuthRefresh();
    expect(refresh).toHaveBeenCalledTimes(1);
    setAuthRefreshImpl(null);
    await triggerAuthRefresh();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
