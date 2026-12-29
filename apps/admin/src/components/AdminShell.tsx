import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ADMIN_NAV_GROUPS = [
  {
    group: 'Overview',
    items: [{ label: 'Dashboard', path: '/', icon: 'dashboard' }],
  },
  {
    group: 'Management',
    items: [
      { label: 'Customers', path: '/customers', icon: 'group' },
      { label: 'Restaurants', path: '/restaurants', icon: 'storefront' },
      { label: 'Riders', path: '/riders', icon: 'two_wheeler' },
      { label: 'Orders', path: '/orders', icon: 'receipt_long' },
    ],
  },
  {
    group: 'Operations',
    items: [
      { label: 'Delivery Assignments', path: '/assignments', icon: 'local_shipping' },
      { label: 'Notifications', path: '/notifications', icon: 'campaign' },
    ],
  },
  {
    group: 'Finance',
    items: [
      { label: 'Pricing & Commission', path: '/pricing-commission', icon: 'percent' },
      { label: 'Finance', path: '/finance', icon: 'payments' },
      { label: 'Config', path: '/config', icon: 'tune' },
      { label: 'Refunds & Reports', path: '/refunds', icon: 'currency_exchange' },
    ],
  },
  {
    group: 'System & Support',
    items: [
      { label: 'Support Tickets', path: '/support', icon: 'support_agent' },
      { label: 'Audit Logs', path: '/audit', icon: 'history' },
      { label: 'Roles & Admins', path: '/roles', icon: 'manage_accounts' },
    ],
  },
];

export const AdminShell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-surface text-on-surface font-body antialiased">
      {open && <div onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-brand-dark/30 lg:hidden" />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-surface border-r border-brand-light flex flex-col justify-between transition-transform duration-state-change lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen shrink-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-gutter-md flex flex-col gap-gutter-md overflow-y-auto">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-brand-light">
            <Link to="/" className="flex items-center gap-2 min-w-0">
              <img src="/decuise-logo.png" alt="decuIse" className="w-8 h-8 rounded-full object-cover shrink-0" />
              <span className="font-headline text-headline-sm text-brand-dark tracking-tight">decuIse</span>
              <span className="px-2 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">Admin</span>
            </Link>
            <button type="button" onClick={() => setOpen(false)} className="lg:hidden text-brand-dark">
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <nav aria-label="Admin navigation" className="flex flex-col gap-gutter-md">
            {ADMIN_NAV_GROUPS.map((grp) => (
              <div key={grp.group}>
                <span className="px-2.5 font-label text-label-sm text-muted-text uppercase tracking-wider block mb-1">
                  {grp.group}
                </span>
                <div className="flex flex-col gap-0.5">
                  {grp.items.map((item) => {
                    const active = location.pathname === item.path;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={() => setOpen(false)}
                        className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-DEFAULT font-label text-label-md transition-colors ${
                          active
                            ? 'bg-brand-orange text-on-brand-orange'
                            : 'text-brand-dark hover:bg-surface-subtle'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{item.icon}</span>
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-gutter-md border-t border-brand-light flex flex-col gap-2">
          <Link
            to="/profile"
            onClick={() => setOpen(false)}
            className="font-label text-label-sm text-brand-dark hover:text-brand-orange truncate"
          >
            {user?.full_name} ({user?.role.replace(/_/g, ' ')})
          </Link>
          <button
            type="button"
            onClick={() => void logout().then(() => navigate('/login'))}
            className="flex items-center gap-2 text-error font-label text-label-md hover:underline"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-surface border-b border-brand-light px-gutter-md md:px-gutter-lg flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setOpen(true)} className="lg:hidden p-2 rounded-DEFAULT border border-brand-light">
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
            <h1 className="font-headline text-headline-sm text-brand-dark">{title}</h1>
          </div>
          <Link
            to="/profile"
            className="px-3 py-1 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm hover:opacity-90"
          >
            {user?.role.replace(/_/g, ' ')}
          </Link>
        </header>

        <main className="flex-1 p-gutter-md md:p-gutter-lg bg-surface-subtle">{children}</main>
      </div>
    </div>
  );
};
