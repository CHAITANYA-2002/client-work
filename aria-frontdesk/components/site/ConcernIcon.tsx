import type { ConcernIcon as Name } from "@/lib/packs/concerns";

const FACE = <path d="M12 30c0-13 8-21 20-21s20 8 20 21c0 15-9 25-20 25S12 45 12 30Z" fill="#F6D9BF" stroke="currentColor" strokeWidth="2.5" />;
const EYES = (
  <>
    <circle cx="25" cy="30" r="2" fill="currentColor" stroke="none" />
    <circle cx="39" cy="30" r="2" fill="currentColor" stroke="none" />
  </>
);
const SMILE = <path d="M26 42c3 4 9 4 12 0" strokeWidth="2.5" />;
const TOOTH = "M18 14c6-4 10 0 14 0s8-4 14 0c6 5 4 15 1 22-2 6-2 17-7 17-4 0-3-13-8-13s-4 13-8 13c-5 0-5-11-7-17-3-7-5-17 1-22Z";

/** Simple pictures a child can read: what's bothering you? */
export function ConcernIcon({ name, className }: { name: Name; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {draw(name)}
    </svg>
  );
}

function draw(name: Name) {
  switch (name) {
    case "pimples":
      return <>{FACE}{EYES}{SMILE}{[[19, 38], [24, 44], [43, 37], [46, 43], [32, 20], [38, 17]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.4" fill="#D9534F" stroke="none" />)}</>;
    case "spots":
      return <>{FACE}{EYES}{SMILE}{[[20, 38, 4], [44, 36, 5], [41, 45, 3], [31, 19, 3]].map(([x, y, r]) => <ellipse key={`${x}${y}`} cx={x} cy={y} rx={r} ry={r * 0.7} fill="#9A6A43" opacity=".75" stroke="none" />)}</>;
    case "wrinkle":
      return <>{FACE}{EYES}{SMILE}<path d="M23 18c6-2 12-2 18 0M22 23c7-2 13-2 20 0M17 31l-3 2M47 31l3 2" strokeWidth="2" /></>;
    case "glow":
      return <>{FACE}{EYES}{SMILE}<path d="M54 10l2 5 5 2-5 2-2 5-2-5-5-2 5-2ZM8 44l1.5 4 4 1.500-4 1.500L8 55l-1.500-4-4-1.500 4-1.500Z" fill="#F2B632" stroke="none" /></>;
    case "hair":
      return <><path d="M14 34C10 14 22 6 32 6s22 8 18 28" fill="#5A3A2E" stroke="currentColor" /><path d="M18 34c0-10 8-14 14-14s14 4 14 14c0 14-7 22-14 22S18 48 18 34Z" fill="#F6D9BF" /><circle cx="27" cy="36" r="2" fill="currentColor" stroke="none" /><circle cx="37" cy="36" r="2" fill="currentColor" stroke="none" /><path d="M28 47c2-2 6-2 8 0M52 40v8M57 36v9M47 50v6" /></>;
    case "razor":
      return <><path d="M14 50 34 30" strokeWidth="5" /><rect x="33" y="10" width="22" height="13" rx="3" transform="rotate(45 44 16)" fill="#DCE6F2" /><path d="M10 22c3 2 3 5 6 7M18 14c3 2 3 5 6 7M28 8c2 2 2 4 4 6" /></>;
    case "itch":
      return <><path d="M10 46c10 8 34 8 44 0V30c0-6-6-8-10-6l-16 6c-8 3-14 0-18 4Z" fill="#F6D9BF" />{[[24, 38], [31, 42], [38, 37], [30, 34]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.3" fill="#D9534F" stroke="none" />)}<path d="M40 8l4 8M48 8l2 8M33 11l4 7" /></>;
    case "lips":
      return <><path d="M6 32c8-10 16-12 20-12 3 0 4 3 6 3s3-3 6-3c4 0 12 2 20 12-8 12-18 16-26 16S14 44 6 32Z" fill="#E58A96" /><path d="M6 32c12 3 18 1 26 1s14 2 26-1" /></>;
    case "face":
      return <>{FACE}{EYES}{SMILE}</>;
    case "drip":
      return <><rect x="20" y="6" width="24" height="28" rx="6" fill="#DDEFF7" /><path d="M20 20h24M32 34v14M28 48h8v6h-8Z" /><path d="M32 54v4" /></>;
    case "tooth":
      return <><path d={TOOTH} fill="#fff" /><path d="M50 8l-5 8h7l-6 9" stroke="#D9534F" strokeWidth="3" /></>;
    case "cavity":
      return <><path d={TOOTH} fill="#fff" /><circle cx="28" cy="24" r="4.500" fill="#5A3A2E" stroke="none" /><circle cx="35" cy="28" r="2.500" fill="#5A3A2E" stroke="none" /></>;
    case "yellow":
      return <><path d={TOOTH} fill="#F3D98B" /><path d="M52 10l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500Z" fill="#F2B632" stroke="none" /></>;
    case "brush":
      return <><path d={TOOTH} fill="#fff" /><path d="M8 56 34 30" strokeWidth="4" /><path d="M34 30l8-8M36 36l8-8" strokeWidth="3" /></>;
    case "braces":
      return <><path d="M8 24c14 8 34 8 48 0v14c-14 10-34 10-48 0Z" fill="#fff" /><path d="M20 29v15M32 31v16M44 29v15M8 32c14 8 34 8 48 0" /><rect x="17" y="33" width="6" height="6" fill="#9FB4C7" /><rect x="29" y="35" width="6" height="6" fill="#9FB4C7" /><rect x="41" y="33" width="6" height="6" fill="#9FB4C7" /></>;
    case "missing":
      return <><path d="M8 24c14 8 34 8 48 0v14c-14 10-34 10-48 0Z" fill="#fff" /><path d="M20 29v15M44 29v15" /><path d="M28 31h8v16h-8Z" fill="#4B2430" stroke="none" /><path d="M28 31v16M36 31v16" /></>;
    case "broken":
      return <><path d={TOOTH} fill="#fff" /><path d="M30 10l4 8-6 5 5 7" stroke="#D9534F" /></>;
    case "child":
      return <><circle cx="32" cy="30" r="20" fill="#F6D9BF" /><path d="M14 24c4-12 14-16 20-14 8 2 14 6 16 14-8 0-12-4-14-8-4 6-14 8-22 8Z" fill="#5A3A2E" /><circle cx="25" cy="33" r="2.200" fill="currentColor" stroke="none" /><circle cx="39" cy="33" r="2.200" fill="currentColor" stroke="none" /><path d="M24 40c4 6 12 6 16 0Z" fill="#fff" /></>;
    default:
      return <><circle cx="32" cy="32" r="24" fill="#EFEAF2" /><path d="M24 26c0-6 4-9 8-9s9 3 9 8c0 6-8 6-8 13" strokeWidth="4" /><circle cx="33" cy="46" r="2.800" fill="currentColor" stroke="none" /></>;
  }
}
