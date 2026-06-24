// Helix brand mark — an inline SVG (double-helix strands in a gradient badge)
// plus the "Helix" wordmark. Crisp at any size, dark-mode aware, no PNG assets.

interface LogoProps {
  /** Badge height. Wordmark scales with it. */
  size?: 'sm' | 'md' | 'lg';
  /** Hide the "Helix" wordmark and show only the mark. */
  markOnly?: boolean;
  className?: string;
}

const SIZES = {
  sm: { box: 24, text: 'text-base' },
  md: { box: 30, text: 'text-lg' },
  lg: { box: 44, text: 'text-3xl' },
} as const;

export function HelixMark({ box = 30 }: { box?: number }) {
  return (
    <svg width={box} height={box} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="helix-badge" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--theme-400)" />
          <stop offset="1" stopColor="var(--theme-600)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#helix-badge)" />
      {/* two interwoven strands */}
      <path d="M12 6 C 22 10, 22 14, 16 16 C 10 18, 10 22, 20 26" stroke="white" strokeWidth="2.1" strokeLinecap="round" fill="none" opacity="0.95" />
      <path d="M20 6 C 10 10, 10 14, 16 16 C 22 18, 22 22, 12 26" stroke="white" strokeWidth="2.1" strokeLinecap="round" fill="none" opacity="0.95" />
      {/* rungs */}
      <line x1="13.5" y1="8.5" x2="18.5" y2="8.5" stroke="white" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
      <line x1="13.5" y1="23.5" x2="18.5" y2="23.5" stroke="white" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

export default function Logo({ size = 'md', markOnly = false, className = '' }: LogoProps) {
  const s = SIZES[size];
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <HelixMark box={s.box} />
      {!markOnly && (
        <span className={`font-bold tracking-tight text-neutral-900 dark:text-neutral-100 ${s.text}`}>
          Helix<span className="text-primary-500">.</span>
        </span>
      )}
    </div>
  );
}
