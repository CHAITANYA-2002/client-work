import ReactDatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { useDashboardFilters } from '../../context/DashboardFiltersContext';

export function DateRangePicker() {
  const { dateFrom, dateTo, setDateRange } = useDashboardFilters();

  return (
    <div className="flex items-center gap-2 bg-neutral-100 rounded-xl px-3 py-1 relative z-50">
      <svg className="w-4 h-4 text-neutral-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
      <ReactDatePicker
        selected={dateFrom}
        onChange={(date) => date && setDateRange(date, dateTo)}
        className="w-[100px] px-1 py-1.5 text-sm bg-transparent border-none focus:outline-none focus:ring-0 text-neutral-700 cursor-pointer"
        dateFormat="MMM d, yyyy"
        maxDate={dateTo}
        popperClassName="z-[9999]"
        portalId="root"
      />
      <span className="text-neutral-400 text-xs">&rarr;</span>
      <ReactDatePicker
        selected={dateTo}
        onChange={(date) => date && setDateRange(dateFrom, date)}
        className="w-[100px] px-1 py-1.5 text-sm bg-transparent border-none focus:outline-none focus:ring-0 text-neutral-700 cursor-pointer"
        dateFormat="MMM d, yyyy"
        minDate={dateFrom}
        maxDate={new Date()}
        popperClassName="z-[9999]"
        portalId="root"
      />
    </div>
  );
}
