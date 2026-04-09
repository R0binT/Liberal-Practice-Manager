/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/apps/desktop/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  collectCoverageFrom: [
    'apps/desktop/src/main/services/security/**/*.ts',
    '!apps/desktop/src/main/services/security/os-unlock.ts',
    'apps/desktop/src/main/services/sync/**/*.ts',
    'apps/desktop/src/main/use-cases/**/*.ts',
    'apps/desktop/src/renderer/lib/utils.ts',
    '!apps/desktop/src/**/*.d.ts',
  ],
  coverageDirectory: 'coverage',
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
};
