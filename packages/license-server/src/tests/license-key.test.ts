import test from 'node:test';
import assert from 'node:assert/strict';

import { generateLicenseKey } from '../license-key.js';

test('generateLicenseKey creates deterministic shape', () => {
  const license = generateLicenseKey();
  assert.match(license.clearKey, /^LPM-[A-F0-9]{6}-[A-F0-9]{6}-[A-F0-9]{6}$/);
  assert.match(license.keyPrefix, /^LPM-[A-F0-9]{6}$/);
});
