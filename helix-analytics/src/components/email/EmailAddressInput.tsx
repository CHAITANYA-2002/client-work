import { useState, useRef, useCallback } from 'react';
import type { EmailAddress } from '../../types';

interface EmailAddressInputProps {
  label: string;
  addresses: EmailAddress[];
  onChange: (addresses: EmailAddress[]) => void;
  placeholder?: string;
}

function isValidEmail(email: string): boolean {
  return email.includes('@') && email.trim().length > 2;
}

export default function EmailAddressInput({ label, addresses, onChange, placeholder }: EmailAddressInputProps) {
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const addAddress = useCallback((raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || !isValidEmail(trimmed)) return;

    // Avoid duplicates
    const exists = addresses.some((a) => a.address.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setInputValue('');
      return;
    }

    onChange([...addresses, { address: trimmed }]);
    setInputValue('');
  }, [addresses, onChange]);

  const removeAddress = useCallback((index: number) => {
    onChange(addresses.filter((_, i) => i !== index));
  }, [addresses, onChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addAddress(inputValue);
    } else if (e.key === 'Backspace' && inputValue === '' && addresses.length > 0) {
      removeAddress(addresses.length - 1);
    }
  }, [inputValue, addresses, addAddress, removeAddress]);

  const handleBlur = useCallback(() => {
    if (inputValue.trim() && isValidEmail(inputValue.trim())) {
      addAddress(inputValue);
    }
  }, [inputValue, addAddress]);

  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    // Handle pasting multiple comma-separated emails
    if (pasted.includes(',')) {
      e.preventDefault();
      const parts = pasted.split(',');
      const newAddresses: EmailAddress[] = [...addresses];
      const seen = new Set(addresses.map((a) => a.address.toLowerCase()));

      for (const part of parts) {
        const trimmed = part.trim();
        if (isValidEmail(trimmed) && !seen.has(trimmed.toLowerCase())) {
          seen.add(trimmed.toLowerCase());
          newAddresses.push({ address: trimmed });
        }
      }

      onChange(newAddresses);
      setInputValue('');
    }
  }, [addresses, onChange]);

  return (
    <div className="flex items-start gap-2">
      <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400 pt-1.5 flex-shrink-0 w-6 text-right">
        {label}
      </label>
      <div
        className="flex-1 flex flex-wrap items-center gap-1 min-h-[32px] px-2 py-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg cursor-text transition-shadow focus-within:ring-2 focus-within:ring-primary-400 focus-within:border-transparent"
        onClick={() => inputRef.current?.focus()}
      >
        {addresses.map((addr, idx) => (
          <span
            key={idx}
            className="inline-flex items-center gap-1 bg-neutral-100 dark:bg-neutral-700 rounded-full text-xs text-neutral-700 dark:text-neutral-300 pl-2 pr-0.5 py-0.5"
          >
            <span className="truncate max-w-[280px]">{addr.name ? `${addr.name} <${addr.address}>` : addr.address}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeAddress(idx);
              }}
              className="p-0.5 rounded-full hover:bg-neutral-200 dark:hover:bg-neutral-600 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
              aria-label={`Remove ${addr.address}`}
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="email"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          onPaste={handlePaste}
          placeholder={addresses.length === 0 ? (placeholder || `Add ${label} recipients...`) : ''}
          className="flex-1 min-w-[120px] bg-transparent border-0 outline-none text-sm text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 py-0.5"
        />
      </div>
    </div>
  );
}
