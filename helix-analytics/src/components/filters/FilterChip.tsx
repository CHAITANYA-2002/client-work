import { useState, useRef, useEffect, type ReactNode } from 'react';

interface FilterChipProps {
  label: string;
  activeLabel?: string;
  isActive: boolean;
  onClear: () => void;
  children: ReactNode;
}

export function FilterChip({ label, activeLabel, isActive, onClear, children }: FilterChipProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-full transition-all ${
          isActive
            ? 'bg-primary-100 text-primary-800 border border-primary-200'
            : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 border border-transparent'
        }`}
      >
        {isActive ? (
          <>
            <span>{label}: {activeLabel}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClear();
                setOpen(false);
              }}
              className="ml-0.5 hover:bg-primary-200 rounded-full p-0.5 transition-colors"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </>
        ) : (
          <>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            {label}
          </>
        )}
      </button>

      {open && (
        <div className="absolute top-full mt-1 left-0 bg-white border border-neutral-200 rounded-xl shadow-lg z-50 min-w-[220px] p-3">
          {children}
        </div>
      )}
    </div>
  );
}
