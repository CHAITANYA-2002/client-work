// FilterBar component
import DatePicker from 'react-datepicker';
import Select from 'react-select';
import 'react-datepicker/dist/react-datepicker.css';
import type { AnalyticsFilters, SelectOption } from '../../types';

interface FilterBarProps {
  filters: AnalyticsFilters;
  onFilterChange: <K extends keyof AnalyticsFilters>(
    key: K,
    value: AnalyticsFilters[K]
  ) => void;
  onReset: () => void;
  products: SelectOption[];
  prices: SelectOption[];
  onProductChange: (productId: string | null) => void;
}

const intervalOptions: SelectOption[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const getThemeVar = (shade: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--theme-${shade}`).trim();

const customSelectStyles = {
  control: (base: any, state: any) => ({
    ...base,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderColor: state.isFocused ? getThemeVar('400') : getThemeVar('200'),
    borderRadius: '12px',
    boxShadow: state.isFocused ? `0 0 0 2px ${getThemeVar('400')}4d` : 'none',
    '&:hover': {
      borderColor: getThemeVar('400'),
    },
    minHeight: '38px',
  }),
  option: (base: any, state: any) => ({
    ...base,
    backgroundColor: state.isSelected ? getThemeVar('400') : state.isFocused ? getThemeVar('100') : 'transparent',
    color: state.isSelected ? '#171717' : '#525252',
    '&:active': {
      backgroundColor: getThemeVar('300'),
    },
  }),
  menu: (base: any) => ({
    ...base,
    borderRadius: '12px',
    overflow: 'hidden',
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
    border: `1px solid ${getThemeVar('200')}`,
  }),
  placeholder: (base: any) => ({
    ...base,
    color: '#a3a3a3',
  }),
  singleValue: (base: any) => ({
    ...base,
    color: '#171717',
  }),
};

export function FilterBar({
  filters,
  onFilterChange,
  onReset,
  products,
  prices,
  onProductChange,
}: FilterBarProps) {
  const handleProductChange = (option: SelectOption | null) => {
    const productId = option?.value || null;
    onFilterChange('productId', productId);
    onFilterChange('priceId', null);
    onProductChange(productId);
  };

  const handlePriceChange = (option: SelectOption | null) => {
    onFilterChange('priceId', option?.value || null);
  };

  const handleIntervalChange = (option: SelectOption | null) => {
    if (option) {
      onFilterChange('interval', option.value as 'daily' | 'weekly' | 'monthly');
    }
  };

  return (
    <div className="card-light p-4">
      <div className="flex flex-wrap items-center gap-4">
        {/* Date range */}
        <div className="flex items-center gap-2 bg-white/50 rounded-xl px-3 py-1 border border-primary-100 relative z-50">
          <svg className="w-4 h-4 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <DatePicker
            selected={filters.dateFrom}
            onChange={(date) => onFilterChange('dateFrom', date)}
            className="w-28 px-2 py-1.5 text-sm bg-transparent border-none focus:outline-none focus:ring-0 text-neutral-700 cursor-pointer"
            dateFormat="MMM d, yyyy"
            maxDate={filters.dateTo || new Date()}
            popperClassName="z-[9999]"
            portalId="root"
          />
          <span className="text-neutral-400">→</span>
          <DatePicker
            selected={filters.dateTo}
            onChange={(date) => onFilterChange('dateTo', date)}
            className="w-28 px-2 py-1.5 text-sm bg-transparent border-none focus:outline-none focus:ring-0 text-neutral-700 cursor-pointer"
            dateFormat="MMM d, yyyy"
            minDate={filters.dateFrom || undefined}
            maxDate={new Date()}
            popperClassName="z-[9999]"
            portalId="root"
          />
        </div>

        {/* Product filter */}
        <div className="min-w-[160px]">
          <Select
            value={products.find((p) => p.value === filters.productId) || null}
            onChange={handleProductChange}
            options={products}
            isClearable
            placeholder="All products"
            className="text-sm"
            styles={customSelectStyles}
          />
        </div>

        {/* Plan filter */}
        <div className="min-w-[160px]">
          <Select
            value={prices.find((p) => p.value === filters.priceId) || null}
            onChange={handlePriceChange}
            options={prices}
            isClearable
            placeholder="All plans"
            className="text-sm"
            styles={customSelectStyles}
            isDisabled={prices.length === 0}
          />
        </div>

        {/* Interval toggle */}
        <div className="flex items-center bg-neutral-100 rounded-xl p-1">
          {intervalOptions.map((option) => (
            <button
              key={option.value}
              onClick={() => handleIntervalChange(option)}
              className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all ${
                filters.interval === option.value
                  ? 'bg-primary-400 text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* Trial toggle */}
        <label className="flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-xl hover:bg-neutral-100 transition-colors">
          <div className={`relative w-10 h-6 rounded-full transition-colors ${filters.trialOnly ? 'bg-primary-400' : 'bg-neutral-200'}`}>
            <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${filters.trialOnly ? 'translate-x-5' : 'translate-x-1'}`} />
          </div>
          <input
            type="checkbox"
            checked={filters.trialOnly}
            onChange={(e) => onFilterChange('trialOnly', e.target.checked)}
            className="sr-only"
          />
          <span className="text-sm font-medium text-neutral-700">Trials</span>
        </label>

        {/* Reset button */}
        <button
          onClick={onReset}
          className="ml-auto flex items-center gap-2 px-4 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Reset
        </button>
      </div>
    </div>
  );
}
