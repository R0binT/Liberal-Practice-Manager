/**
 * Lets the authenticated shell call into App-level auth refresh after IPC lock events,
 * without prop drilling through the router tree.
 */
type AuthRefresh = () => Promise<void>;

let authRefreshImpl: AuthRefresh | null = null;

export const setAuthRefreshImpl = (fn: AuthRefresh | null): void => {
  authRefreshImpl = fn;
};

export const triggerAuthRefresh = async (): Promise<void> => {
  if (authRefreshImpl) {
    await authRefreshImpl();
  }
};
