'use client';

import { useEffect, useState } from 'react';

interface MemoryFile {
  path: string;
  checksum: string;
  updated_at: string;
  pushed_by: string;
}

export function MemoryTable() {
  const [files, setFiles] = useState<MemoryFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const repo = new URLSearchParams(window.location.search).get('repo') ?? '';
    const token = localStorage.getItem('aim_token');

    if (!token) {
      setError('Not authenticated — use `aim init` to connect your account.');
      setLoading(false);
      return;
    }

    const apiBase = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001';

    fetch(`${apiBase}/sync/pull?repo=${encodeURIComponent(repo)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => {
        if (!r.ok) throw new Error(`API error ${r.status}`);
        return r.json() as Promise<{ ok: boolean; files: MemoryFile[] }>;
      })
      .then((data) => setFiles(data.files))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Unknown error'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p style={{ color: 'var(--text-muted)' }}>Loading…</p>;
  if (error) return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: '0.5rem',
      padding: '1.5rem',
      color: 'var(--text-muted)',
    }}>
      {error}
    </div>
  );
  if (files.length === 0) return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: '0.5rem',
      padding: '2rem',
      textAlign: 'center',
      color: 'var(--text-muted)',
    }}>
      No memories synced yet. Run <code>aim init</code> then <code>aim index</code> to get started.
    </div>
  );

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '0.75rem', overflow: 'hidden' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--border)' }}>
            {['Path', 'Pushed by', 'Last updated', 'Checksum'].map((h) => (
              <th key={h} style={{ textAlign: 'left', padding: '0.75rem 1rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {files.map((f) => (
            <tr key={f.path} style={{ borderBottom: '1px solid var(--border)' }}>
              <td style={{ padding: '0.75rem 1rem' }}>
                <code style={{ color: 'var(--accent)', fontSize: '0.8125rem' }}>{f.path}</code>
              </td>
              <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)' }}>{f.pushed_by}</td>
              <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)' }}>
                {new Date(f.updated_at).toLocaleDateString()}
              </td>
              <td style={{ padding: '0.75rem 1rem', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                {f.checksum.slice(0, 8)}…
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
