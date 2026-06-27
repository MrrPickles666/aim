import { Router, type IRouter, Response } from 'express';
import { z } from 'zod';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { db } from '../db/client.js';

export const router: IRouter = Router();

// ─── schemas ────────────────────────────────────────────────────────────────

const MemoryFileSchema = z.object({
  path: z.string().min(1),         // relative: e.g. "memory/project.md"
  content: z.string(),
  checksum: z.string().length(64), // sha256 hex
  updatedAt: z.string().datetime(),
});

const PushBodySchema = z.object({
  repo: z.string().min(1),          // "owner/repo"
  files: z.array(MemoryFileSchema).min(1).max(100),
});

const PullQuerySchema = z.object({
  repo: z.string().min(1),
  since: z.string().datetime().optional(),
});

// ─── POST /sync/push ─────────────────────────────────────────────────────────

router.post('/push', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const parse = PushBodySchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: parse.error.flatten() });
    return;
  }

  const { repo, files } = parse.data;
  const userId = req.user!.sub;

  try {
    // Upsert each memory file keyed by (repo, path)
    const results = await Promise.all(
      files.map((f) =>
        db.query(
          `INSERT INTO memory_files (repo, path, content, checksum, updated_at, pushed_by)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (repo, path)
           DO UPDATE SET content = $3, checksum = $4, updated_at = $5, pushed_by = $6
           WHERE memory_files.checksum <> $4
           RETURNING path, checksum`,
          [repo, f.path, f.content, f.checksum, f.updatedAt, userId]
        )
      )
    );

    const updated = results.flatMap((r) => r.rows.map((row: { path: string }) => row.path));
    res.json({ ok: true, updated: updated.length, paths: updated });
  } catch (err) {
    console.error('sync/push error', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ─── GET /sync/pull ──────────────────────────────────────────────────────────

router.get('/pull', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const parse = PullQuerySchema.safeParse(req.query);
  if (!parse.success) {
    res.status(400).json({ error: parse.error.flatten() });
    return;
  }

  const { repo, since } = parse.data;

  try {
    const result = since
      ? await db.query(
          `SELECT path, content, checksum, updated_at FROM memory_files
           WHERE repo = $1 AND updated_at > $2
           ORDER BY updated_at DESC`,
          [repo, since]
        )
      : await db.query(
          `SELECT path, content, checksum, updated_at FROM memory_files
           WHERE repo = $1
           ORDER BY updated_at DESC`,
          [repo]
        );

    res.json({ ok: true, files: result.rows });
  } catch (err) {
    console.error('sync/pull error', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// ─── GET /sync/status ────────────────────────────────────────────────────────

router.get('/status', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  const repo = req.query['repo'] as string | undefined;
  if (!repo) {
    res.status(400).json({ error: 'Missing repo query param' });
    return;
  }

  try {
    const result = await db.query(
      `SELECT COUNT(*) AS total_files,
              MAX(updated_at) AS last_push,
              COUNT(DISTINCT pushed_by) AS contributors
       FROM memory_files WHERE repo = $1`,
      [repo]
    );
    res.json({ ok: true, ...result.rows[0] });
  } catch (err) {
    console.error('sync/status error', err);
    res.status(500).json({ error: 'Database error' });
  }
});
