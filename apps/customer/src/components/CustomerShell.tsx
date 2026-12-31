import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useLocationContext } from '../context/LocationContext';

export const CustomerShell: React.FC<{ children: React.ReactNode; hideMobileHeader?: boolean }> = ({
  children,
  hideMobileHeader = false,
}) => {
  const { user, logout } = useAuth();
  const { items } = useCart();
  const { locationLabel, detected } = useLocationContext();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchText, setSearchText] = useState('');
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Hide mobile bottom nav whenever a text input is focused or the soft keyboard opens
  useEffect(() => {
    const isTextField = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA') return true;
      if (tag === 'INPUT') {
        const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color', 'range'].includes(type);
      }
      return el.isContentEditable;
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isTextField(e.target)) setKeyboardOpen(true);
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!isTextField(document.activeElement)) setKeyboardOpen(false);
      }, 120);
    };

    const baseHeight = window.innerHeight;
    const onViewportResize = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const shrunk = baseHeight - vv.height > 120;
      if (shrunk) {
        setKeyboardOpen(true);
      } else if (!isTextField(document.activeElement)) {
        setKeyboardOpen(false);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.visualViewport?.addEventListener('resize', onViewportResize);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
    };
  }, []);

  const cartCount = items.reduce((s, i) => s + i.quantity, 0);

  const mobileLocationTitle = detected?.label || (locationLabel ? locationLabel.split('•')[0].trim() : 'Home');
  const mobileLocationSubtitle =
    [detected?.line1, detected?.city].filter(Boolean).join(', ') || locationLabel || 'Tap to set delivery location';

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(searchText.trim() ? `/search?q=${encodeURIComponent(searchText.trim())}` : '/search');
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body antialiased">
      {/* Mobile Clean 2-Line Location Header (Home page only) */}
      {!hideMobileHeader && location.pathname === '/' && (
        <header className="md:hidden sticky top-0 z-40 bg-surface border-b border-brand-light pt-[env(safe-area-inset-top)]">
          <div className="px-gutter-md py-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate('/addresses')}
              className="flex-1 min-w-0 text-left flex flex-col items-start gap-0.5 active:opacity-75 transition-opacity"
            >
              <span className="inline-flex items-center gap-1 max-w-full">
                <span className="font-headline text-[19px] leading-tight font-extrabold text-brand-dark truncate">
                  {mobileLocationTitle}
                </span>
                <span className="material-symbols-outlined text-[20px] text-brand-dark shrink-0" aria-hidden="true">
                  chevron_right
                </span>
              </span>
              <span className="font-body text-[13px] leading-snug text-muted-text truncate w-full">
                {mobileLocationSubtitle}
              </span>
            </button>

            <Link
              to="/"
              aria-label="decuise Home"
              className="shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark"
            >
              <img
                src="/decuise-logo-round.png"
                alt="decuise"
                className="w-11 h-11 rounded-full object-cover shadow-sm"
              />
            </Link>
          </div>
        </header>
      )}

      {/* Desktop Sticky Compact Header (unchanged) */}
      <header className="hidden md:block sticky top-0 z-40 bg-surface border-b border-brand-light pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin h-16 flex items-center justify-between gap-gutter-md">
          {/* Left: Logo + Delivery Location */}
          <div className="flex items-center gap-gutter-md lg:gap-gutter-lg shrink-0">
            <Link
              to="/"
              className="flex items-center gap-gutter-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark rounded-sm"
            >
              <img src="/decuise-logo.png" alt="decuIse" className="w-9 h-9 rounded-full object-cover shrink-0" />
              <span className="font-headline text-headline-sm text-brand-dark tracking-tight">decuIse</span>
            </Link>

            <button
              type="button"
              onClick={() => navigate('/addresses')}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light text-brand-dark hover:border-brand-dark transition-colors duration-state-change max-w-[165px] sm:max-w-[240px]"
            >
              <span className="material-symbols-outlined text-[18px] text-brand-orange shrink-0" aria-hidden="true">location_on</span>
              <span className="font-label text-label-sm sm:text-label-md text-brand-dark truncate">{locationLabel}</span>
              <span className="material-symbols-outlined text-[15px] text-muted-text shrink-0" aria-hidden="true">keyboard_arrow_down</span>
            </button>
          </div>

          {/* Center: Search Bar */}
          <div className="hidden md:block flex-1 max-w-md">
            <form
              onSubmit={submitSearch}
              role="search"
              className="flex items-center gap-gutter-sm w-full bg-surface-subtle border border-brand-light rounded-full px-4 py-1.5 focus-within:border-brand-dark transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px] text-muted-text" aria-hidden="true">search</span>
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                aria-label="Search restaurants or dishes"
                placeholder="Search restaurants, cuisines, or dishes"
                className="w-full bg-transparent border-0 p-0 text-body-md text-brand-dark placeholder:text-muted-text focus:ring-0"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center px-3.5 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover transition-colors duration-state-change shrink-0"
              >
                Search
              </button>
            </form>
          </div>

          {/* Right: Nav + Profile + Cart */}
          <div className="flex items-center gap-gutter-sm lg:gap-gutter-md shrink-0">
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-gutter-md">
              <Link
                to="/"
                className={`font-label text-label-lg transition-colors duration-state-change ${
                  location.pathname === '/' ? 'text-brand-orange' : 'text-brand-dark hover:text-brand-orange'
                }`}
              >
                Restaurants
              </Link>
              <Link
                to="/favourites"
                className={`font-label text-label-lg transition-colors duration-state-change ${
                  location.pathname === '/favourites' ? 'text-brand-orange' : 'text-muted-text hover:text-brand-dark'
                }`}
              >
                Favourites
              </Link>
              <Link
                to="/orders"
                className={`font-label text-label-lg transition-colors duration-state-change ${
                  location.pathname.startsWith('/orders') ? 'text-brand-orange' : 'text-muted-text hover:text-brand-dark'
                }`}
              >
                Orders
              </Link>
            </nav>

            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-surface border border-brand-light text-brand-dark font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person</span>
                  <span>{user.full_name.split(' ')[0]}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout().then(() => navigate('/login'))}
                  aria-label="Sign out"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface border border-brand-light text-muted-text hover:text-brand-dark hover:bg-surface-subtle transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-surface border border-brand-light text-brand-dark font-label text-label-md hover:bg-surface-subtle transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person</span>
                <span>Sign in</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/cart')}
              className="inline-flex items-center justify-center gap-gutter-sm px-3.5 sm:px-4 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">shopping_bag</span>
              <span className="hidden sm:inline">Cart</span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1.5 rounded-full bg-brand-purple text-brand-white font-label text-label-sm tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-section">{children}</main>

      {/* Desktop Footer */}
      <footer className="hidden md:block bg-surface-subtle border-t border-brand-light">
        <div className="max-w-7xl mx-auto px-page-margin py-gutter-xl flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <img src="/decuise-logo.png" alt="decuIse" className="w-6 h-6 rounded-full object-cover shrink-0" />
            <span className="font-label text-label-lg text-brand-dark">decuIse</span>
            <span className="font-body text-body-sm text-muted-text ml-2">Customer Platform</span>
          </div>
          <div className="flex items-center gap-gutter-lg text-muted-text font-label text-label-md">
            <Link to="/discover" className="hover:text-brand-dark transition-colors">Restaurants</Link>
            <Link to="/orders" className="hover:text-brand-dark transition-colors">Track Order</Link>
            <Link to="/payments" className="hover:text-brand-dark transition-colors">Payments</Link>
            <Link to="/support" className="hover:text-brand-dark transition-colors">Support</Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (hidden while typing / soft keyboard open) */}
      {!keyboardOpen && (
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-surface border-t border-brand-light px-1 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] grid grid-cols-5 shadow-[0_-2px_10px_rgba(36,35,31,0.06)]"
      >
        <button
          type="button"
          onClick={() => {
            if (location.pathname !== '/') {
              navigate('/');
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] touch-manipulation select-none active:opacity-70 ${
            location.pathname === '/' && location.hash !== '#featured' ? 'text-brand-orange' : 'text-muted-text'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">home</span>
          <span className="font-label text-label-sm">Home</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/search')}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] touch-manipulation select-none active:opacity-70 ${
            location.pathname === '/search' ? 'text-brand-orange' : 'text-muted-text'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">search</span>
          <span className="font-label text-label-sm">Explore</span>
        </button>
        <Link
          to="/favourites"
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] touch-manipulation select-none active:opacity-70 ${
            location.pathname === '/favourites' ? 'text-brand-orange' : 'text-muted-text'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">favorite</span>
          <span className="font-label text-label-sm">Saved</span>
        </Link>
        <Link
          to="/orders"
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] touch-manipulation select-none active:opacity-70 ${
            location.pathname.startsWith('/orders') ? 'text-brand-orange' : 'text-muted-text'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">receipt_long</span>
          <span className="font-label text-label-sm">Orders</span>
        </Link>
        <Link
          to={user ? '/profile' : '/login'}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] touch-manipulation select-none active:opacity-70 ${
            location.pathname === '/profile' || location.pathname === '/login' ? 'text-brand-orange' : 'text-muted-text'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">person</span>
          <span className="font-label text-label-sm">{user ? 'Profile' : 'Sign in'}</span>
        </Link>
      </nav>
      )}
    </div>
  );
};
