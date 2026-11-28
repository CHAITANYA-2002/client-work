/** The clinic's own photo, or a drawn doctor until one is added in Settings. */
export function DoctorPortrait({ slug, has, name }: { slug: string; has: boolean; name: string }) {
  if (has) return <img src={`/api/img/${slug}/doctor`} alt={name} className="aspect-[4/5] w-full max-w-[300px] rounded-3xl object-cover" />;
  return (
    <svg viewBox="0 0 240 300" className="w-full max-w-[300px] rounded-3xl bg-brand/10" role="img" aria-label={`Drawing standing in for a photo of ${name}`}>
      <path d="M20 300c4-74 42-96 100-96s96 22 100 96Z" fill="#fff" />
      <path d="M96 206c6 18 14 26 24 26s18-8 24-26l-10-14h-28Z" fill="#EBBB94" />
      <path d="M92 204 120 250l28-46 16 8-22 88H98l-22-88Z" fill="#F4F6F8" />
      <path d="M120 250 100 300h40Z" fill="rgb(var(--brand))" opacity=".85" />
      <path d="M62 122c-8-62 22-92 58-92s66 30 58 92c-4 30-10 48-16 60H78c-6-12-12-30-16-60Z" fill="#33211C" />
      <path d="M74 118c0-40 20-60 46-60s46 20 46 60c0 44-22 74-46 74s-46-30-46-74Z" fill="#F1C39D" />
      <path d="M72 112c6-38 30-50 46-50 22 0 44 14 50 50-16-4-28-14-34-26-12 16-36 24-62 26Z" fill="#33211C" />
      <g fill="none" stroke="#33211C" strokeWidth="4"><circle cx="100" cy="126" r="15" /><circle cx="140" cy="126" r="15" /><path d="M115 126h10" /></g>
      <circle cx="100" cy="127" r="4.500" fill="#33211C" /><circle cx="140" cy="127" r="4.500" fill="#33211C" />
      <path d="M106 160c6 9 22 9 28 0" stroke="#9C3B3B" strokeWidth="4.500" fill="none" strokeLinecap="round" />
      <path d="M78 212c-10 30-4 52 20 54M162 212c10 30 4 46-14 56" stroke="#2D3A45" strokeWidth="6" fill="none" strokeLinecap="round" />
      <circle cx="144" cy="272" r="11" fill="#2D3A45" /><circle cx="144" cy="272" r="5" fill="#9FB0BD" />
    </svg>
  );
}
