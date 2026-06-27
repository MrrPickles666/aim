import { Suspense } from 'react';
import { MemoryTable } from '../components/MemoryTable';

export default function DashboardPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Header */}
      <header style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        padding: '0 2rem',
        height: 56,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <span style={{ fontWeight: 700, fontSize: '1.125rem', letterSpacing: '-0.02em' }}>
          🧠 AIM
        </span>
        <nav style={{ display: 'flex', gap: '1.5rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          <a href="/dashboard">Dashboard</a>
          <a href="/settings">Settings</a>
          <a href="https://github.com/MrrPickles666/aim">Docs</a>
        </nav>
      </header>

      {/* Main */}
      <main style={{ flex: 1, padding: '2rem', maxWidth: 1100, margin: '0 auto', width: '100%' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.25rem' }}>Team Memory</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '2rem' }}>
          All <code>.ai/</code> memories synced across your team.
        </p>

        <Suspense fallback={<p style={{ color: 'var(--text-muted)' }}>Loading memories…</p>}>
          <MemoryTable />
        </Suspense>
      </main>
    </div>
  );
}
