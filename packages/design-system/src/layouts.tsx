import React from 'react';

export interface NavItem {
  label: string;
  path: string;
  active?: boolean;
  onClick: () => void;
}

export const AppShell: React.FC<{
  brandSubtitle: string;
  navItems: NavItem[];
  userLabel?: string;
  onLogout?: () => void;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}> = ({ brandSubtitle, navItems, userLabel, onLogout, headerRight, children }) => (
  <div className="dec-shell">
    <aside className="dec-sidebar">
      <div style={{ padding: '4px 10px 20px', borderBottom: '1px solid var(--dec-border)' }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--dec-primary)', letterSpacing: '-0.02em' }}>
          DECuise
        </div>
        <div style={{ fontSize: 12, color: 'var(--dec-text-secondary)', fontWeight: 600 }}>
          {brandSubtitle}
        </div>
      </div>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 16, flex: 1 }}>
        {navItems.map((item) => (
          <button
            key={item.path}
            onClick={item.onClick}
            style={{
              textAlign: 'left',
              padding: '10px 12px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontSize: 14,
              fontWeight: item.active ? 700 : 500,
              backgroundColor: item.active ? 'var(--dec-primary-soft)' : 'transparent',
              color: item.active ? 'var(--dec-primary)' : 'var(--dec-text)',
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>
      {onLogout && (
        <button className="dec-btn dec-btn-secondary" onClick={onLogout} style={{ width: '100%' }}>
          Sign Out
        </button>
      )}
    </aside>
    <div className="dec-main">
      <header className="dec-topbar">
        <div style={{ fontWeight: 700, fontSize: 15 }}>{brandSubtitle}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {headerRight}
          {userLabel && (
            <span style={{ fontSize: 13, color: 'var(--dec-text-secondary)', fontWeight: 500 }}>
              {userLabel}
            </span>
          )}
        </div>
      </header>
      <main className="dec-content">{children}</main>
    </div>
  </div>
);

export const AuthLayout: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div
    style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
      backgroundColor: 'var(--dec-bg-light)',
    }}
  >
    <div className="dec-card" style={{ width: '100%', maxWidth: 420, padding: 28 }}>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--dec-primary)' }}>DECuise</div>
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: '8px 0 4px' }}>{title}</h1>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--dec-text-secondary)' }}>{subtitle}</p>
      </div>
      {children}
    </div>
  </div>
);
