/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/apps/desktop/src', '<rootDir>/packages/application/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  collectCoverageFrom: [
    'apps/desktop/src/main/adapters/security/**/*.ts',
    '!apps/desktop/src/main/adapters/security/os-unlock.ts',
    'apps/desktop/src/main/adapters/sync/**/*.ts',
    'packages/application/src/**/*.ts',
    'apps/desktop/src/renderer/lib/utils.ts',
    '!apps/desktop/src/**/*.d.ts',
  ],
  coverageDirectory: 'coverage',
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
};
