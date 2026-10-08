/**
 * Copy note: packages/shared is not in Jest roots yet.
 * The parent will add roots so this file is discovered.
 */
import { MIN_APP_PASSWORD_LENGTH } from '../constants';

describe('constants', () => {
  it('exports the minimum app password length', () => {
    expect(MIN_APP_PASSWORD_LENGTH).toBe(10);
  });
});
