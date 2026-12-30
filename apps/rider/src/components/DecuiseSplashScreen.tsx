import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export const DecuiseSplashScreen: React.FC = () => {
  const [visible, setVisible] = useState(() => Capacitor.isNativePlatform());
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const fadeTimer = setTimeout(() => setFadingOut(true), 2550);
    const hideTimer = setTimeout(() => setVisible(false), 3000);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] grid grid-rows-[1fr_auto_1fr] items-center justify-items-center w-full min-h-[100dvh] bg-white select-none px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2.75rem,env(safe-area-inset-bottom))] transition-all duration-[450ms] ease-out ${
        fadingOut ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      role="status"
      aria-label="Loading decuise"
    >
      <style>{`
        @keyframes decuiseLogoSpring {
          0%   { opacity: 0; transform: scale(0.72) translateY(14px); }
          65%  { opacity: 1; transform: scale(1.04) translateY(-2px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes decuiseHaloPulse {
          0%   { opacity: 0; transform: scale(0.78); }
          50%  { opacity: 0.45; transform: scale(1.16); }
          100% { opacity: 0; transform: scale(1.38); }
        }
        @keyframes decuiseInkWrite {
          0%   { clip-path: inset(-24px 100% -24px -24px); transform: translateY(4px); opacity: 0.15; }
          12%  { opacity: 1; }
          100% { clip-path: inset(-24px -24px -24px -24px); transform: translateY(0); opacity: 1; }
        }
        @keyframes decuiseRuleDraw {
          0%   { opacity: 0; transform: scaleX(0); }
          100% { opacity: 1; transform: scaleX(1); }
        }
        @keyframes decuiseAttributionIn {
          0%   { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .ds-logo-wrap {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ds-halo {
          position: absolute;
          inset: -6px;
          border-radius: 9999px;
          background: radial-gradient(circle, rgba(238, 62, 20, 0.28) 0%, rgba(238, 62, 20, 0) 70%);
          animation: decuiseHaloPulse 1.3s cubic-bezier(0.22, 1, 0.36, 1) 0.18s forwards;
          opacity: 0;
        }
        .ds-logo {
          position: relative;
          animation: decuiseLogoSpring 0.72s cubic-bezier(0.22, 1, 0.36, 1) forwards;
          opacity: 0;
        }
        .ds-wordmark {
          font-family: 'Great Vibes', 'Brush Script MT', cursive;
          animation: decuiseInkWrite 1.35s cubic-bezier(0.37, 0, 0.22, 1) 0.42s forwards;
          clip-path: inset(-24px 100% -24px -24px);
          opacity: 0;
        }
        .ds-rule {
          transform-origin: center;
          animation: decuiseRuleDraw 0.45s cubic-bezier(0.22, 1, 0.36, 1) 1.55s forwards;
          opacity: 0;
        }
        .ds-attribution {
          font-family: 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif;
          animation: decuiseAttributionIn 0.6s cubic-bezier(0.22, 1, 0.36, 1) 1.5s forwards;
          opacity: 0;
        }
      `}</style>

      <div className="w-full" />

      <div className="flex flex-col items-center -mt-6">
        <div className="ds-logo-wrap">
          <span className="ds-halo" aria-hidden="true" />
          <img
            src="/decuise-logo.png"
            alt="decuise"
            className="ds-logo w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover shadow-[0_10px_28px_rgba(238,62,20,0.22)]"
          />
        </div>

        <span
          className="ds-wordmark mt-7 px-6 py-2 text-[62px] sm:text-[72px] leading-[1.08] font-normal text-[#141414] tracking-[0.01em] whitespace-nowrap"
          aria-label="decuise"
        >
          decuise
        </span>

        <span className="ds-rule mt-1 h-[2.5px] w-8 rounded-full bg-[#EE3E14]/85" aria-hidden="true" />
      </div>

      <div className="self-end ds-attribution flex flex-col items-center text-center gap-0.5">
        <span className="text-[11px] sm:text-[12px] font-normal text-[#8E8E93] tracking-[0.14em] lowercase">
          from
        </span>
        <span className="text-[17px] sm:text-[19px] font-semibold text-[#141414] tracking-[0.03em] leading-none">
          Black peak
        </span>
      </div>
    </div>
  );
};
