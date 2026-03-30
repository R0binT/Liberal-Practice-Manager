/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  collectCoverageFrom: [
    'src/main/services/security/**/*.ts',
    '!src/main/services/security/os-unlock.ts',
    'src/main/services/sync/**/*.ts',
    'src/main/use-cases/**/*.ts',
    'src/renderer/lib/utils.ts',
    '!src/**/*.d.ts',
  ],
  coverageDirectory: 'coverage',
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
};
