import { useBillingInterval, BillingInterval } from '../../context/BillingIntervalContext';

const intervalOptions: { value: BillingInterval; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'half_yearly', label: 'Half-Yearly' },
  { value: 'yearly', label: 'Yearly' },
];

interface IntervalToggleProps {
  className?: string;
}

export function IntervalToggle({ className = '' }: IntervalToggleProps) {
  const { billingInterval, setBillingInterval } = useBillingInterval();

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span className="text-sm font-medium text-neutral-600">Billing:</span>
      <div className="flex items-center bg-neutral-100 rounded-xl p-1">
        {intervalOptions.map((option) => (
          <button
            key={option.value}
            onClick={() => setBillingInterval(option.value)}
            className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all ${
              billingInterval === option.value
                ? 'bg-primary-400 text-neutral-900 shadow-sm'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
