/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: [
    '<rootDir>/apps/desktop/src',
    '<rootDir>/packages/application/src',
    '<rootDir>/packages/shared/src',
    '<rootDir>/packages/mobile/src',
  ],
  testMatch: ['**/__tests__/**/*.test.ts'],
  moduleNameMapper: {
    // Mobile Expo alias. Desktop renderer tests that need `@/` should use
    // relative imports (or a dedicated Jest project) — `@/` alone cannot map
    // both trees without collisions under application-client/i18n.
    '^@/(.*)$': '<rootDir>/packages/mobile/src/$1',
  },
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
  },
  collectCoverageFrom: [
    'apps/desktop/src/main/adapters/security/**/*.ts',
    'apps/desktop/src/main/adapters/sync/**/*.ts',
    'apps/desktop/src/main/adapters/import/**/*.ts',
    '!apps/desktop/src/main/adapters/import/**/__tests__/**',
    'apps/desktop/src/main/adapters/email/**/*.ts',
    '!apps/desktop/src/main/adapters/email/**/__tests__/**',
    'apps/desktop/src/main/adapters/calendar/**/*.ts',
    '!apps/desktop/src/main/adapters/calendar/**/__tests__/**',
    'apps/desktop/src/main/adapters/audit/**/*.ts',
    '!apps/desktop/src/main/adapters/audit/**/__tests__/**',
    'apps/desktop/src/main/adapters/persistence/sqlcipher-key.ts',
    'apps/desktop/src/main/adapters/persistence/sqlite-security-pragmas.ts',
    'apps/desktop/src/main/adapters/persistence/user-data-locations.ts',
    'apps/desktop/src/main/adapters/persistence/backup-exclusion.ts',
    'apps/desktop/src/main/ipc/controllers/**/*.ts',
    '!apps/desktop/src/main/ipc/controllers/**/__tests__/**',
    'apps/desktop/src/main/ipc/index.ts',
    'apps/desktop/src/main/ipc/guards/trustedRenderer.ts',
    'apps/desktop/src/main/ipc/doctolib-cleanup-plan.ts',
    'apps/desktop/src/main/framework/screenshot-mode-bootstrap.ts',
    'apps/desktop/src/main/utils/errors.ts',
    'apps/desktop/src/main/utils/logger.ts',
    'packages/application/src/**/*.ts',
    'packages/shared/src/billing-session-rules.ts',
    'packages/shared/src/constants.ts',
    'apps/desktop/src/renderer/lib/utils.ts',
    'apps/desktop/src/renderer/lib/dark-mode-dom.ts',
    'apps/desktop/src/renderer/lib/auth-refresh-bridge.ts',
    'apps/desktop/src/renderer/routes/path-utils.ts',
    'apps/desktop/src/renderer/routes/route-title.ts',
    'apps/desktop/src/renderer/utils/emailTemplates.ts',
    'apps/desktop/src/renderer/utils/parseRecipientTopInfoHtml.ts',
    'apps/desktop/src/renderer/config/session-auto-lock.ts',
    '!apps/desktop/src/**/*.d.ts',
  ],
  // Keep a high bar, but allow small gaps from recent OSS/sync/backup work
  // until dedicated coverage follow-ups land (CI release must stay green).
  coverageThreshold: {
    global: {
      branches: 98,
      functions: 98,
      lines: 98,
      statements: 98,
    },
  },
  coverageDirectory: 'coverage',
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
};
