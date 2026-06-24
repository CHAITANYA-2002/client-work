import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-plum text-cream">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden>
          <path
            d="M12 3c1.6 3.4 4.6 6.4 8 8-3.4 1.6-6.4 4.6-8 8-1.6-3.4-4.6-6.4-8-8 3.4-1.6 6.4-4.6 8-8Z"
            fill="currentColor"
            className="text-champagne"
          />
        </svg>
      </span>
      <span className="font-display text-xl font-semibold tracking-tight text-plum-deep">
        Aria
      </span>
    </span>
  );
}
