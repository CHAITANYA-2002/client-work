/** A brass cloche on deep emerald: the dining-room mark. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="16" fill="#1f5641" />
      <rect x="2.5" y="2.5" width="59" height="59" rx="13.5" fill="none" stroke="#c29a5b" strokeOpacity="0.45" />
      <path d="M15 41a17 17 0 0 1 34 0z" fill="#c29a5b" />
      <circle cx="32" cy="21.5" r="2.6" fill="#c29a5b" />
      <rect x="11" y="42.5" width="42" height="3.2" rx="1.6" fill="#f5ecdc" />
      <path d="M22 37a11 11 0 0 1 7-9" stroke="#f5ecdc" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  )
}

export function Logo({ dark = false, sub }: { dark?: boolean; sub?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="leading-tight">
        <span className={`font-display block text-[19px] font-semibold ${dark ? 'text-white' : 'text-ink'}`}>Rasoi</span>
        {sub && <span className={`block text-[11px] font-medium ${dark ? 'text-white/55' : 'text-mute'}`}>{sub}</span>}
      </span>
    </span>
  )
}

export function FoodMark({ veg }: { veg: boolean }) {
  return <span className={veg ? 'veg-mark' : 'nonveg-mark'} title={veg ? 'Veg' : 'Non-veg'} />
}
