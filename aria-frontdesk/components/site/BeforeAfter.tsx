"use client";

import { useState } from "react";

type Art = "spots" | "pimples" | "hair" | "teeth" | "gap" | "lines";

const DOTS: [number, number, number][] = [[60, 120, 7], [92, 150, 5], [128, 132, 8], [160, 168, 6], [200, 140, 7], [232, 172, 5], [110, 190, 6], [178, 205, 8], [72, 196, 4], [246, 118, 6], [146, 96, 5], [208, 92, 6]];

/** A drawing that stands in until the clinic adds its own photos. */
function Drawing({ art, after }: { art: Art; after: boolean }) {
  const skin = after ? "#F3CFAE" : "#EBC29E";
  return (
    <svg viewBox="0 0 300 260" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="300" height="260" fill={art === "teeth" || art === "gap" ? "#C96F76" : skin} />
      {(art === "pimples" || art === "spots") && (
        <>
          <path d="M0 40c60-30 240-30 300 0v220H0Z" fill={after ? "#F6D6B8" : "#EDC7A4"} />
          {DOTS.slice(0, after ? 2 : 12).map(([x, y, r], i) => art === "pimples"
            ? <g key={i}><circle cx={x} cy={y} r={r + 3} fill="#E58B78" opacity={after ? 0.25 : 0.5} /><circle cx={x} cy={y} r={r - 1} fill="#D2554D" opacity={after ? 0.35 : 0.95} /></g>
            : <ellipse key={i} cx={x} cy={y} rx={r * 2.4} ry={r * 1.6} fill="#8A5A36" opacity={after ? 0.12 : 0.42} />)}
          {after && <path d="M40 80c40-26 120-30 170-14" stroke="#fff" strokeWidth="16" opacity=".28" fill="none" strokeLinecap="round" />}
        </>
      )}
      {art === "lines" && (
        <>
          <path d="M0 60c60-34 240-34 300 0v200H0Z" fill="#F2CDAC" />
          {[96, 122, 148].map((y, i) => <path key={y} d={`M${60 + i * 4} ${y}c50-12 130-12 180 0`} stroke="#B98258" strokeWidth={after ? 1.5 : 4.5} opacity={after ? 0.3 : 0.85} fill="none" strokeLinecap="round" />)}
        </>
      )}
      {art === "hair" && (
        <>
          <rect width="300" height="260" fill="#3B271F" />
          <path d={after ? "M146 0c-4 90 2 180 4 260h6c4-90 2-180-4-260Z" : "M110 0c-14 90-10 180 10 260h60c22-90 20-180 0-260Z"} fill="#E4BE9B" />
          {Array.from({ length: after ? 40 : 18 }, (_, i) => <path key={i} d={`M${(i * 37) % 300} 0c${6 - (i % 5) * 3} 90 ${(i % 7) - 3} 170 ${(i % 9) - 4} 260`} stroke="#2A1A14" strokeWidth="3" opacity=".7" fill="none" />)}
        </>
      )}
      {(art === "teeth" || art === "gap") && (
        <>
          <path d="M10 60c80 40 200 40 280 0v140c-80 46-200 46-280 0Z" fill="#7A2E39" />
          {Array.from({ length: 6 }, (_, i) => {
            if (art === "gap" && !after && i === 2) return null;
            return <path key={i} d={`M${28 + i * 41} ${78 + [8, 14, 18, 18, 14, 8][i]}h36v66c0 20-36 20-36 0Z`} fill={after ? "#FFFDF7" : art === "gap" ? "#F4EBD6" : "#E6CB82"} stroke="#D9C7A0" />;
          })}
          {!after && art === "teeth" && [60, 140, 200].map((x) => <ellipse key={x} cx={x} cy="140" rx="9" ry="6" fill="#B58A3C" opacity=".55" />)}
        </>
      )}
    </svg>
  );
}

export function BeforeAfter({ art, before, after, alt, words }: { art: Art; before?: string; after?: string; alt: string; words: { before: string; after: string; drag: string } }) {
  const [x, setX] = useState(50);
  return (
    <div className="relative aspect-[300/260] w-full select-none overflow-hidden rounded-xl bg-mist">
      <div className="absolute inset-0">{after ? <img src={after} alt={`${alt}, ${words.after}`} className="h-full w-full object-cover" /> : <Drawing art={art} after />}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>{before ? <img src={before} alt={`${alt}, ${words.before}`} className="h-full w-full object-cover" /> : <Drawing art={art} after={false} />}</div>
      <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">{words.before}</span>
      <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">{words.after}</span>
      <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${x}%` }}>
        <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-lg text-ink shadow-lg">⇆</span>
      </span>
      <input type="range" min={2} max={98} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label={`${alt}: ${words.drag}`} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
    </div>
  );
}
