import { createContext, useContext, useState, ReactNode, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

export type Granularity = 'daily' | 'weekly' | 'monthly';
export type CompareMode = 'none' | 'previous_period' | 'same_period_last_year' | 'custom';

interface DashboardFiltersContextType {
  dateFrom: Date;
  dateTo: Date;
  setDateRange: (from: Date, to: Date) => void;
  granularity: Granularity;
  setGranularity: (g: Granularity) => void;
  compareMode: CompareMode;
  setCompareMode: (mode: CompareMode) => void;
  comparisonDateFrom: Date | null;
  comparisonDateTo: Date | null;
  setCustomComparison: (from: Date, to: Date) => void;
  dateFromStr: string;
  dateToStr: string;
  comparisonDateFromStr: string | null;
  comparisonDateToStr: string | null;
}

const DashboardFiltersContext = createContext<DashboardFiltersContextType | undefined>(undefined);

function getDefaultDateFrom(): Date {
  const d = new Date();
  d.setDate(1); // First day of current month
  d.setHours(0, 0, 0, 0);
  return d;
}

function getDefaultDateTo(): Date {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

function formatDateStr(d: Date): string {
  return d.toISOString().split('T')[0];
}

/** Parse a date string from URL, returns null if invalid */
function parseUrlDate(str: string | null): Date | null {
  if (!str) return null;
  const d = new Date(str + 'T00:00:00'); // Force local timezone
  if (isNaN(d.getTime())) return null;
  return d;
}

/** Parse granularity from URL, returns null if invalid */
function parseGranularity(str: string | null): Granularity | null {
  if (str === 'daily' || str === 'weekly' || str === 'monthly') return str;
  return null;
}

function getComparisonDates(
  dateFrom: Date,
  dateTo: Date,
  mode: CompareMode
): { from: Date; to: Date } | null {
  if (mode === 'none') return null;

  const periodMs = dateTo.getTime() - dateFrom.getTime();

  if (mode === 'previous_period') {
    return {
      from: new Date(dateFrom.getTime() - periodMs),
      to: new Date(dateFrom.getTime()),
    };
  }

  if (mode === 'same_period_last_year') {
    const from = new Date(dateFrom);
    from.setFullYear(from.getFullYear() - 1);
    const to = new Date(dateTo);
    to.setFullYear(to.getFullYear() - 1);
    return { from, to };
  }

  return null; // Custom is handled separately
}

export function DashboardFiltersProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read initial values from URL, fall back to defaults
  const [dateFrom, setDateFrom] = useState<Date>(
    () => parseUrlDate(searchParams.get('from')) ?? getDefaultDateFrom()
  );
  const [dateTo, setDateTo] = useState<Date>(
    () => parseUrlDate(searchParams.get('to')) ?? getDefaultDateTo()
  );
  const [granularity, setGranularityState] = useState<Granularity>(
    () => parseGranularity(searchParams.get('g')) ?? 'daily'
  );
  const [compareMode, setCompareMode] = useState<CompareMode>('none');
  const [customCompFrom, setCustomCompFrom] = useState<Date | null>(null);
  const [customCompTo, setCustomCompTo] = useState<Date | null>(null);

  // Sync date range to both state and URL
  const setDateRange = useCallback((from: Date, to: Date) => {
    setDateFrom(from);
    setDateTo(to);
    setSearchParams(prev => {
      prev.set('from', formatDateStr(from));
      prev.set('to', formatDateStr(to));
      return prev;
    }, { replace: true });
  }, [setSearchParams]);

  // Sync granularity to both state and URL
  const setGranularity = useCallback((g: Granularity) => {
    setGranularityState(g);
    setSearchParams(prev => {
      prev.set('g', g);
      return prev;
    }, { replace: true });
  }, [setSearchParams]);

  const setCustomComparison = (from: Date, to: Date) => {
    setCustomCompFrom(from);
    setCustomCompTo(to);
  };

  const comparisonDates = useMemo(() => {
    if (compareMode === 'custom') {
      return customCompFrom && customCompTo
        ? { from: customCompFrom, to: customCompTo }
        : null;
    }
    return getComparisonDates(dateFrom, dateTo, compareMode);
  }, [dateFrom, dateTo, compareMode, customCompFrom, customCompTo]);

  const dateFromStr = formatDateStr(dateFrom);
  const dateToStr = formatDateStr(dateTo);
  const comparisonDateFromStr = comparisonDates ? formatDateStr(comparisonDates.from) : null;
  const comparisonDateToStr = comparisonDates ? formatDateStr(comparisonDates.to) : null;

  return (
    <DashboardFiltersContext.Provider
      value={{
        dateFrom,
        dateTo,
        setDateRange,
        granularity,
        setGranularity,
        compareMode,
        setCompareMode,
        comparisonDateFrom: comparisonDates?.from ?? null,
        comparisonDateTo: comparisonDates?.to ?? null,
        setCustomComparison,
        dateFromStr,
        dateToStr,
        comparisonDateFromStr,
        comparisonDateToStr,
      }}
    >
      {children}
    </DashboardFiltersContext.Provider>
  );
}

export function useDashboardFilters() {
  const context = useContext(DashboardFiltersContext);
  if (context === undefined) {
    throw new Error('useDashboardFilters must be used within a DashboardFiltersProvider');
  }
  return context;
}
