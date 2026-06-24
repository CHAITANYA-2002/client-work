import { useDashboardFilters, Granularity } from '../../context/DashboardFiltersContext';

const options: { value: Granularity; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export function GranularityToggle() {
  const { granularity, setGranularity } = useDashboardFilters();

  return (
    <div className="flex items-center bg-neutral-100 rounded-xl p-1">
      {options.map((option) => (
        <button
          key={option.value}
          onClick={() => setGranularity(option.value)}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
            granularity === option.value
              ? 'bg-white text-neutral-900 shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
