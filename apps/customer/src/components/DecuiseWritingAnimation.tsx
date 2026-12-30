import React from 'react';

export const DecuiseWritingAnimation: React.FC<{
  showWelcome?: boolean;
  fadingOut?: boolean;
  className?: string;
}> = ({ fadingOut = false, className = '' }) => {
  return (
    <div
      className={`flex flex-col items-center justify-between w-full min-h-screen bg-white select-none py-16 px-6 transition-opacity duration-500 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${className}`}
    >
      <style>{`
        @keyframes decuiseLogoIn {
          0% { opacity: 0; transform: scale(0.84) translateY(10px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes decuiseCursiveWrite {
          0% { clip-path: inset(-16px 100% -16px -16px); opacity: 0.4; }
          10% { opacity: 1; }
          100% { clip-path: inset(-16px -16px -16px -16px); opacity: 1; }
        }
        @keyframes decuiseBrandIn {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .decuise-splash-logo {
          animation: decuiseLogoIn 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
          opacity: 0;
        }
        .decuise-splash-cursive {
          font-family: 'Dancing Script', 'Brush Script MT', cursive;
          animation: decuiseCursiveWrite 1.25s cubic-bezier(0.37, 0, 0.25, 1) 0.45s forwards;
          clip-path: inset(-16px 100% -16px -16px);
          opacity: 0;
        }
        .decuise-splash-brand {
          font-family: 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif;
          animation: decuiseBrandIn 0.6s cubic-bezier(0.22, 1, 0.36, 1) 1.35s forwards;
          opacity: 0;
        }
      `}</style>

      {/* Top spacer for balanced vertical rhythm */}
      <div className="h-4" />

      {/* Center: circular logo + cursive writing animation */}
      <div className="flex flex-col items-center gap-10">
        <img
          src="/decuise-logo.png"
          alt="decuise"
          className="decuise-splash-logo w-36 h-36 sm:w-40 sm:h-40 rounded-full object-cover shadow-sm"
        />
        <span
          className="decuise-splash-cursive text-[58px] sm:text-[66px] leading-none font-semibold text-[#111111] tracking-wide px-3 py-1"
          aria-label="decuise"
        >
          decuise
        </span>
      </div>

      {/* Bottom: from Black peak in Poppins */}
      <div className="decuise-splash-brand flex flex-col items-center text-center leading-tight mb-6">
        <span className="text-[22px] sm:text-[24px] font-normal text-[#111111]/85 tracking-wide">
          from
        </span>
        <span className="text-[30px] sm:text-[34px] font-medium text-[#111111] tracking-tight mt-0.5">
          Black peak
        </span>
      </div>
    </div>
  );
};
