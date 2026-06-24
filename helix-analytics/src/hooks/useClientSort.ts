import { useState, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

type SortDirection = 'asc' | 'desc';

interface UseClientSortOptions<T> {
  data: T[];
  defaultSortBy?: string;
  defaultSortDirection?: SortDirection;
  comparators?: Record<string, Record<string, number>>;
  /** When provided, sort state is persisted in URL search params with this prefix (e.g. 'cases' → 'cases_sort', 'cases_dir') */
  urlPrefix?: string;
}

interface UseClientSortReturn<T> {
  sortedData: T[];
  sortBy: string;
  sortDirection: SortDirection;
  handleSort: (field: string) => void;
}

export function useClientSort<T>({
  data,
  defaultSortBy = '',
  defaultSortDirection = 'asc',
  comparators = {},
  urlPrefix,
}: UseClientSortOptions<T>): UseClientSortReturn<T> {
  const [searchParams, setSearchParams] = urlPrefix ? useSearchParams() : [null, null];

  const sortKey = urlPrefix ? `${urlPrefix}_sort` : '';
  const dirKey = urlPrefix ? `${urlPrefix}_dir` : '';

  const urlSortBy = searchParams?.get(sortKey) || '';
  const urlSortDir = (searchParams?.get(dirKey) as SortDirection) || '';

  const [localSortBy, setLocalSortBy] = useState(defaultSortBy);
  const [localSortDir, setLocalSortDir] = useState<SortDirection>(defaultSortDirection);

  const sortBy = urlPrefix ? (urlSortBy || defaultSortBy) : localSortBy;
  const sortDirection = urlPrefix ? (urlSortDir || defaultSortDirection) : localSortDir;

  const handleSort = useCallback((field: string) => {
    const newDir = sortBy === field ? (sortDirection === 'asc' ? 'desc' : 'asc') : 'asc';
    if (urlPrefix && setSearchParams) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set(sortKey, field);
        next.set(dirKey, newDir);
        return next;
      });
    } else {
      if (sortBy === field) {
        setLocalSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setLocalSortBy(field);
        setLocalSortDir('asc');
      }
    }
  }, [sortBy, sortDirection, urlPrefix, setSearchParams, sortKey, dirKey]);

  const sortedData = useMemo(() => {
    if (!sortBy) return data;

    return [...data].sort((a, b) => {
      const record = a as Record<string, unknown>;
      const recordB = b as Record<string, unknown>;
      const aVal = record[sortBy];
      const bVal = recordB[sortBy];

      // Check if we have a custom comparator for this field
      const fieldComparator = comparators[sortBy];
      if (fieldComparator) {
        const aRank = fieldComparator[String(aVal)] ?? 999;
        const bRank = fieldComparator[String(bVal)] ?? 999;
        return sortDirection === 'asc' ? aRank - bRank : bRank - aRank;
      }

      // Handle nulls — always push to bottom
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      // Numeric comparison
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }

      // Boolean comparison
      if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
        return sortDirection === 'asc'
          ? (aVal === bVal ? 0 : aVal ? 1 : -1)
          : (aVal === bVal ? 0 : aVal ? -1 : 1);
      }

      // String comparison (case-insensitive)
      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      const result = aStr.localeCompare(bStr);
      return sortDirection === 'asc' ? result : -result;
    });
  }, [data, sortBy, sortDirection, comparators]);

  return { sortedData, sortBy, sortDirection, handleSort };
}

// ─── Predefined comparators ──────────────────────────────────────────

export const TASK_PRIORITY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export const TASK_STATUS_ORDER: Record<string, number> = {
  open: 0,
  in_progress: 1,
  completed: 2,
  canceled: 3,
};

export const SUBSCRIPTION_STATUS_ORDER: Record<string, number> = {
  active: 0,
  trialing: 1,
  past_due: 2,
  unpaid: 3,
  canceled: 4,
  incomplete: 5,
  incomplete_expired: 6,
};

export const INVOICE_STATUS_ORDER: Record<string, number> = {
  open: 0,
  paid: 1,
  draft: 2,
  void: 3,
  uncollectible: 4,
};

export const ACTIVITY_TYPE_ORDER: Record<string, number> = {
  call: 0,
  email: 1,
  whatsapp: 2,
  meeting: 3,
  demo: 4,
  chat: 5,
  note: 6,
  other: 7,
};

export const CASE_TYPE_ORDER: Record<string, number> = {
  past_due: 0,
  trial_conversion: 1,
  cancellation_prevention: 2,
  win_back: 3,
};

export const CASE_STATUS_ORDER: Record<string, number> = {
  open: 0,
  in_progress: 1,
  resolved: 2,
  closed: 3,
};
