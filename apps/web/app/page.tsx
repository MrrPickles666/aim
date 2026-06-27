export default function HomePage() {
  return (
    <main style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '2rem', padding: '2rem' }}>
      <div style={{ textAlign: 'center', maxWidth: 600 }}>
        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🧠</div>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 700, marginBottom: '0.5rem' }}>
          AIM <span style={{ color: 'var(--accent)' }}>AI Memory</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem', marginBottom: '2rem' }}>
          Universal AI context management — keep every AI agent in sync with your codebase.
        </p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <a
            href="/dashboard"
            style={{
              background: 'var(--accent)',
              color: '#fff',
              padding: '0.75rem 2rem',
              borderRadius: '0.5rem',
              fontWeight: 600,
              fontSize: '1rem',
            }}
          >
            Open Dashboard
          </a>
          <a
            href="https://github.com/MrrPickles666/aim"
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
              padding: '0.75rem 2rem',
              borderRadius: '0.5rem',
              fontWeight: 600,
              fontSize: '1rem',
            }}
          >
            GitHub →
          </a>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', width: '100%', maxWidth: 700 }}>
        {[
          { icon: '📂', title: '.ai/ standard', desc: 'Open folder spec for AI memory — works with any model.' },
          { icon: '⚡', title: 'CLI & Extension', desc: '`aim init` + VS Code panel. Seconds to onboard.' },
          { icon: '🔄', title: 'Team sync', desc: 'Push/pull memories across your whole team. Always in context.' },
          { icon: '💰', title: 'Cut token costs', desc: 'Score & budget your context. Stop paying for noise.' },
        ].map((f) => (
          <div
            key={f.title}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '0.75rem',
              padding: '1.25rem',
            }}
          >
            <div style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>{f.icon}</div>
            <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>{f.title}</div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{f.desc}</div>
          </div>
        ))}
      </div>
    </main>
  );
}
