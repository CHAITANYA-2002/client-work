import { cx } from "../ui";

/** Aria, drawn: a friendly face with a headset. She smiles when idle, opens her mouth when she talks. */
export function AriaFace({ className, talking, listening }: { className?: string; talking?: boolean; listening?: boolean }) {
  return (
    <span className={cx("relative inline-block", className)} aria-hidden>
      {listening && <span className="absolute inset-0 animate-ping rounded-full bg-white/30" style={{ animationDuration: "1.6s" }} />}
      <svg viewBox="0 0 120 120" className="relative h-full w-full">
        <circle cx="60" cy="60" r="60" fill="#F6E6D8" />
        <clipPath id="aria-clip"><circle cx="60" cy="60" r="60" /></clipPath>
        <g clipPath="url(#aria-clip)">
          <path d="M14 128c2-26 20-34 46-34s44 8 46 34Z" fill="rgb(var(--brand))" />
          <path d="M44 96c4 8 10 11 16 11s12-3 16-11l-5-4H49Z" fill="#E9B48C" />
          <path d="M28 62c-4-30 12-48 32-48s36 18 32 48c-1 14-4 24-8 30H36c-4-6-7-16-8-30Z" fill="#33211C" />
          <path d="M36 56c0-20 10-30 24-30s24 10 24 30c0 24-12 38-24 38S36 80 36 56Z" fill="#F1C39D" />
          <path d="M36 54c2-18 14-24 22-24 12 0 24 6 26 24-8-2-14-8-17-14-6 8-18 13-31 14Z" fill="#33211C" />
          <g className="origin-center">
            <circle cx="50" cy="60" r="3.4" fill="#33211C" />
            <circle cx="70" cy="60" r="3.4" fill="#33211C" />
            <circle cx="51.2" cy="58.9" r="1.1" fill="#fff" />
            <circle cx="71.2" cy="58.9" r="1.1" fill="#fff" />
          </g>
          <circle cx="44" cy="69" r="4.5" fill="#EFA58A" opacity=".55" />
          <circle cx="76" cy="69" r="4.5" fill="#EFA58A" opacity=".55" />
          {talking ? (
            <ellipse cx="60" cy="76" rx="6.5" ry="5" fill="#9C3B3B"><animate attributeName="ry" values="2;6;3;5;2" dur="0.7s" repeatCount="indefinite" /></ellipse>
          ) : (
            <path d="M51 73c3 6 15 6 18 0" stroke="#9C3B3B" strokeWidth="3" fill="none" strokeLinecap="round" />
          )}
          <path d="M30 60a30 30 0 0 1 60 0" fill="none" stroke="#2D1B28" strokeWidth="4" />
          <rect x="25" y="56" width="10" height="18" rx="5" fill="#2D1B28" />
          <rect x="85" y="56" width="10" height="18" rx="5" fill="#2D1B28" />
          <path d="M30 73c2 12 10 15 20 15" fill="none" stroke="#2D1B28" strokeWidth="3" />
          <circle cx="52" cy="88" r="3.4" fill="#2D1B28" />
        </g>
      </svg>
    </span>
  );
}
