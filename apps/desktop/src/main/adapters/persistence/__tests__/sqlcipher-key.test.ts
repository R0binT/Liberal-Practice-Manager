import { clearMasterKey, setMasterKey } from '../../security/context';
import { deriveSqlCipherKey, isSqlCipherKeyAvailable, sqlCipherKeyPragma } from '../sqlcipher-key';

describe('sqlcipher-key', () => {
  afterEach(() => {
    clearMasterKey();
  });

  it('returns undefined and reports the key unavailable when security is not loaded', () => {
    clearMasterKey();
    expect(deriveSqlCipherKey()).toBeUndefined();
    expect(isSqlCipherKeyAvailable()).toBe(false);
  });

  it('derives a stable raw SQLCipher key from the master key', () => {
    setMasterKey(Buffer.alloc(32, 4));
    const first = deriveSqlCipherKey();
    const second = deriveSqlCipherKey();
    expect(first).toBe(second);
    expect(first).toMatch(/^x'[0-9a-f]{64}'$/);
    expect(isSqlCipherKeyAvailable()).toBe(true);
  });

  it('quotes the raw key for key and rekey pragmas', () => {
    expect(sqlCipherKeyPragma('key', "x'abcd'")).toBe(`key = "x'abcd'"`);
    expect(sqlCipherKeyPragma('rekey', "x'ef01'")).toBe(`rekey = "x'ef01'"`);
  });
});
