import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';

interface DateInputProps {
  value: string;                // YYYY-MM-DD string
  onChange: (val: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  isClearable?: boolean;
  maxDate?: Date;
  minDate?: Date;
}

/** Converts "YYYY-MM-DD" → Date (local midnight) */
function parseDate(s: string): Date | null {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Converts Date → "YYYY-MM-DD" */
function formatISO(d: Date | null): string {
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function DateInput({
  value,
  onChange,
  disabled = false,
  placeholder = 'Select date...',
  className,
  isClearable = true,
  maxDate,
  minDate,
}: DateInputProps) {
  const inputClass = className ||
    'w-full px-3 py-2 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent cursor-pointer';

  return (
    <DatePicker
      selected={parseDate(value)}
      onChange={(date: Date | null) => onChange(formatISO(date))}
      className={inputClass}
      dateFormat="MMM d, yyyy"
      placeholderText={placeholder}
      disabled={disabled}
      isClearable={isClearable && !disabled}
      maxDate={maxDate}
      minDate={minDate}
      popperClassName="z-[9999]"
      portalId="root"
    />
  );
}
