import { Pool } from 'pg';

export const db = new Pool({
  connectionString: process.env['DATABASE_URL'] ?? 'postgresql://localhost:5432/aim',
  max: 10,
});

/** Create schema on startup (idempotent) */
export async function migrate(): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS memory_files (
      id          BIGSERIAL PRIMARY KEY,
      repo        TEXT NOT NULL,
      path        TEXT NOT NULL,
      content     TEXT NOT NULL,
      checksum    CHAR(64) NOT NULL,
      updated_at  TIMESTAMPTZ NOT NULL,
      pushed_by   TEXT NOT NULL,
      UNIQUE (repo, path)
    );
    CREATE INDEX IF NOT EXISTS idx_memory_files_repo_updated
      ON memory_files (repo, updated_at DESC);
  `);
}
