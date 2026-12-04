import React from 'react';

interface AuthenixLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  showProjectTitle?: boolean;
  className?: string;
}

export function AuthenixMark({
  className = 'w-7 h-7',
  variant = 'dark',
}: {
  className?: string;
  variant?: 'light' | 'dark';
}) {
  const shieldFill = variant === 'dark' ? '#0F172A' : '#0F172A';
  const shieldStroke = variant === 'dark' ? '#38BDF8' : '#1D4ED8';
  const docFill = variant === 'dark' ? '#1E293B' : '#1E293B';
  const docStroke = '#E2E8F0';
  const scanLine = '#22D3EE';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0 transition-transform duration-200 group-hover:scale-105`}
    >
      <path
        d="M32 6L11 14.5V31.5C11 45.2 20.1 56.2 32 59.5C43.9 56.2 53 45.2 53 31.5V14.5L32 6Z"
        fill={shieldFill}
        stroke={shieldStroke}
        strokeWidth="2.75"
        strokeLinejoin="round"
      />
      <path
        d="M24 19H34.5L41 25.5V43C41 44.1 40.1 45 39 45H24C22.9 45 22 44.1 22 43V21C22 19.9 22.9 19 24 19Z"
        fill={docFill}
        stroke={docStroke}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path d="M34.5 19V25.5H41" stroke={scanLine} strokeWidth="2.1" strokeLinejoin="round" />
      <path d="M17.5 32.5H46.5" stroke={scanLine} strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M26.5 38.2L30.2 41.8L37.5 34.5"
        stroke="#38BDF8"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AuthenixLogo({
  variant = 'light',
  size = 'md',
  showTagline = false,
  showProjectTitle = false,
  className = '',
}: AuthenixLogoProps) {
  const iconSize = size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-9 h-9' : 'w-7 h-7';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';
  const mainColor = variant === 'dark' ? 'text-white' : 'text-slate-900';
  const aiAccent = variant === 'dark' ? 'text-cyan-400' : 'text-blue-700';

  return (
    <div className={`group inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <AuthenixMark className={iconSize} variant={variant} />
      <div className="min-w-0">
        <div
          className={`font-display ${textSize} font-extrabold tracking-tight leading-none whitespace-nowrap ${mainColor}`}
        >
          <span>AUTHENIX </span>
          <span className={aiAccent}>AI</span>
        </div>
        {showProjectTitle && (
          <p
            className={`text-[11px] leading-snug mt-1 ${
              variant === 'dark' ? 'text-slate-400' : 'text-slate-600'
            }`}
          >
            AI-Based Document Forgery and Tampering Detection System
          </p>
        )}
        {showTagline && (
          <p
            className={`text-[11px] leading-snug mt-0.5 ${
              variant === 'dark' ? 'text-cyan-300' : 'text-blue-700'
            }`}
          >
            Trust Every Document. Detect Every Alteration.
          </p>
        )}
      </div>
    </div>
  );
}
