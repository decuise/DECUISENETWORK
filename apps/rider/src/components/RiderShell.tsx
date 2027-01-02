import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const RiderShell: React.FC<{
  availability?: string;
  onToggleAvailability?: () => void;
  children: React.ReactNode;
}> = ({ availability = 'OFFLINE', onToggleAvailability, children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body antialiased">
      {/* Top Mobile Header */}
      <header className="sticky top-0 z-40 bg-surface border-b border-brand-light px-gutter-md py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <img src="/decuise-logo.png" alt="decuIse" className="w-9 h-9 rounded-full object-cover shrink-0" />
          <div className="min-w-0">
            <span className="font-label text-label-sm text-muted-text block">decuIse Rider</span>
            <span className="font-title text-title-md text-brand-dark block truncate">
              Hi, {user?.full_name.split(' ')[0] || 'Rider'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onToggleAvailability && availability !== 'ON_DELIVERY' && (
            <button
              type="button"
              onClick={onToggleAvailability}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full inline-block ${
                  availability === 'ONLINE' ? 'bg-success' : 'bg-error'
                }`}
              />
              <span>{availability === 'ONLINE' ? 'Online' : 'Offline'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout().then(() => navigate('/login'))}
            aria-label="Logout"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface border border-brand-light text-muted-text hover:text-brand-dark"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 px-gutter-md py-gutter-md pb-24 flex flex-col gap-gutter-md max-w-2xl w-full mx-auto">
        {children}
      </main>

      {/* Mobile Bottom Navigation (5 unique tabs: Home, Maps, History, Earnings, Profile) */}
      <nav aria-label="Rider bottom navigation" className="fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-brand-light px-1 py-2 grid grid-cols-5">
        <Link to="/" className={`flex flex-col items-center gap-0.5 ${location.pathname === '/' ? 'text-brand-orange' : 'text-muted-text'}`}>
          <span className="material-symbols-outlined text-[22px]">home</span>
          <span className="font-label text-label-sm">Home</span>
        </Link>
        <Link to="/map" className={`flex flex-col items-center gap-0.5 ${location.pathname === '/map' ? 'text-brand-orange' : 'text-muted-text'}`}>
          <span className="material-symbols-outlined text-[22px]">map</span>
          <span className="font-label text-label-sm">Maps</span>
        </Link>
        <Link to="/history" className={`flex flex-col items-center gap-0.5 ${location.pathname === '/history' ? 'text-brand-orange' : 'text-muted-text'}`}>
          <span className="material-symbols-outlined text-[22px]">history</span>
          <span className="font-label text-label-sm">History</span>
        </Link>
        <Link to="/earnings" className={`flex flex-col items-center gap-0.5 ${location.pathname === '/earnings' ? 'text-brand-orange' : 'text-muted-text'}`}>
          <span className="material-symbols-outlined text-[22px]">account_balance_wallet</span>
          <span className="font-label text-label-sm">Earnings</span>
        </Link>
        <Link to="/profile" className={`flex flex-col items-center gap-0.5 ${location.pathname === '/profile' ? 'text-brand-orange' : 'text-muted-text'}`}>
          <span className="material-symbols-outlined text-[22px]">person</span>
          <span className="font-label text-label-sm">Profile</span>
        </Link>
      </nav>
    </div>
  );
};
