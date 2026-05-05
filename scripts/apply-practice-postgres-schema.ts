/**
 * Applies {@link POSTGRES_SCHEMA_SQL} and {@link POSTGRES_SCHEMA_MIGRATIONS} to the database
 * pointed at by DATABASE_URL (PostgreSQL connection string).
 *
 * Usage: DATABASE_URL=postgres://... npm run db:apply-practice-postgres-schema
 */

import { Pool } from 'pg';

import { POSTGRES_SCHEMA_MIGRATIONS, POSTGRES_SCHEMA_SQL } from '@practice-manager/shared';

const resolveDatabaseUrl = (): string => {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error('Set DATABASE_URL to a PostgreSQL connection string.');
  }
  return url;
};

const applyPracticePostgresSchema = async (): Promise<void> => {
  const pool = new Pool({ connectionString: resolveDatabaseUrl() });
  try {
    await pool.query(POSTGRES_SCHEMA_SQL);
    for (const migration of POSTGRES_SCHEMA_MIGRATIONS) {
      await pool.query(migration);
    }
  } finally {
    await pool.end();
  }
};

void applyPracticePostgresSchema()
  .then(() => {
    console.log('Practice manager PostgreSQL schema applied.');
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
