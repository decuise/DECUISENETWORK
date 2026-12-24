import React from 'react';

export const DecuiseWritingAnimation: React.FC<{
  showWelcome?: boolean;
  className?: string;
}> = ({ showWelcome = false, className = '' }) => {
  return (
    <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
      {/* Animated handwritten stroke logo mark */}
      <div className="relative flex flex-col items-center">
        <svg
          viewBox="0 0 320 92"
          className="w-[260px] sm:w-[300px] h-auto overflow-visible"
          role="img"
          aria-label="Decuise"
        >
          {/* Cloche dome accent above */}
          <path
            d="M126 24 C126 11 194 11 194 24"
            fill="none"
            stroke="#6D4AA6"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="decuise-swoosh-path"
            style={{ animationDelay: '0.2s' }}
          />
          <circle
            cx="160"
            cy="9.5"
            r="3"
            fill="#6D4AA6"
            className="decuise-fade-up"
            style={{ animationDelay: '0.55s' }}
          />

          {/* Handwriting stroke-draw text */}
          <text
            x="160"
            y="64"
            textAnchor="middle"
            fill="#D95326"
            stroke="#D95326"
            strokeWidth="1.6"
            strokeLinejoin="round"
            strokeLinecap="round"
            className="decuise-stroke-text font-display"
            style={{
              fontSize: '54px',
              fontWeight: 700,
              letterSpacing: '-1.5px',
            }}
          >
            Decuise
          </text>

          {/* Animated underline swoosh */}
          <path
            d="M62 76 Q160 88 258 72"
            fill="none"
            stroke="#EFEA5A"
            strokeWidth="6"
            strokeLinecap="round"
            className="decuise-swoosh-path"
          />
        </svg>
      </div>

      {showWelcome && (
        <div className="mt-4 flex flex-col items-center gap-1.5">
          <h1 className="decuise-fade-up font-display text-[26px] leading-[32px] font-bold text-brand-dark tracking-tight">
            Welcome to Decuise
          </h1>
          <p className="decuise-fade-up-late font-body text-body-md text-muted-text">
            Good Food. On Time.
          </p>
        </div>
      )}
    </div>
  );
};
