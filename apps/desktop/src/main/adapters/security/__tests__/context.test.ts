import {
  APPLICATION_LOCKED_USER_MESSAGE,
  assertUnlockedMasterKey,
  clearMasterKey,
  getMasterKey,
  isApplicationLockedError,
  isUnlocked,
  setMasterKey,
} from '../context';

describe('security context', () => {
  const masterKey = Buffer.alloc(32, 4);

  beforeEach(() => {
    clearMasterKey();
  });

  afterEach(() => {
    clearMasterKey();
  });

  it('reports locked until a master key is set', () => {
    expect(isUnlocked()).toBe(false);
    expect(getMasterKey()).toBeNull();
    expect(() => assertUnlockedMasterKey()).toThrow(APPLICATION_LOCKED_USER_MESSAGE);
  });

  it('reports unlocked after a master key is set', () => {
    setMasterKey(masterKey);
    expect(isUnlocked()).toBe(true);
    expect(getMasterKey()?.equals(masterKey)).toBe(true);
    expect(() => assertUnlockedMasterKey()).not.toThrow();
  });

  it('recognizes the locked application error', () => {
    expect(isApplicationLockedError(new Error(APPLICATION_LOCKED_USER_MESSAGE))).toBe(true);
    expect(isApplicationLockedError(new Error('other'))).toBe(false);
    expect(isApplicationLockedError(APPLICATION_LOCKED_USER_MESSAGE)).toBe(false);
  });
});
