import React from 'react';

export const ComingSoonPage: React.FC = () => {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#FDFBF8] flex flex-col items-center justify-center px-6 py-12 text-center select-none">
      {/* Subtle warm ambient glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-28 w-[420px] h-[420px] rounded-full bg-brand-orange/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-24 w-[380px] h-[380px] rounded-full bg-brand-yellow/25 blur-3xl"
      />

      <main className="relative z-10 max-w-xl w-full flex flex-col items-center gap-6">
        {/* App Logo */}
        <div className="flex flex-col items-center gap-3">
          <img
            src="/decuise-logo.png"
            alt="decuise"
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover shadow-lg ring-4 ring-white"
          />
          <span className="font-display text-2xl sm:text-[28px] font-extrabold text-brand-dark tracking-tight">
            decuise
          </span>
        </div>

        {/* Status Pill */}
        <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-orange-tint border border-brand-orange/25 font-label text-label-sm font-semibold text-brand-orange tracking-wide uppercase">
          <span className="w-2 h-2 rounded-full bg-brand-orange animate-pulse" />
          Launching Soon
        </span>

        {/* Main Headline */}
        <div className="flex flex-col gap-3">
          <h1 className="font-display text-[36px] sm:text-[48px] leading-[1.08] font-extrabold text-brand-dark tracking-tight">
            We Are Coming Soon
          </h1>
          <p className="font-body text-[15px] sm:text-[17px] leading-relaxed text-muted-text max-w-md mx-auto">
            Something delicious is cooking in your neighborhood. We&apos;re putting the final touches on{' '}
            <strong className="text-brand-dark font-semibold">decuise</strong> to bring fresh local food straight to your doorstep.
          </p>
        </div>

        {/* Feature Highlights */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4">
          <div className="bg-white/85 backdrop-blur-sm border border-brand-light rounded-2xl p-4 flex flex-col items-center gap-1.5 shadow-sm">
            <span className="w-9 h-9 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">restaurant</span>
            </span>
            <span className="font-label text-label-sm font-semibold text-brand-dark">Local Kitchens</span>
            <span className="font-body text-[12px] text-muted-text">Curated fresh menus</span>
          </div>

          <div className="bg-white/85 backdrop-blur-sm border border-brand-light rounded-2xl p-4 flex flex-col items-center gap-1.5 shadow-sm">
            <span className="w-9 h-9 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">location_on</span>
            </span>
            <span className="font-label text-label-sm font-semibold text-brand-dark">Live Tracking</span>
            <span className="font-body text-[12px] text-muted-text">Door-to-door updates</span>
          </div>

          <div className="bg-white/85 backdrop-blur-sm border border-brand-light rounded-2xl p-4 flex flex-col items-center gap-1.5 shadow-sm">
            <span className="w-9 h-9 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">two_wheeler</span>
            </span>
            <span className="font-label text-label-sm font-semibold text-brand-dark">Fast Delivery</span>
            <span className="font-body text-[12px] text-muted-text">Hot meals, right on time</span>
          </div>
        </div>
      </main>

      <footer className="relative z-10 mt-12 font-body text-[12px] text-muted-text">
        &copy; {new Date().getFullYear()} decuise &middot; All rights reserved
      </footer>
    </div>
  );
};
