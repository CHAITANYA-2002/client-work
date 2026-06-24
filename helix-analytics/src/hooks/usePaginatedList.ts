import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PaginationMeta } from '../types';

interface UsePaginatedListOptions<TFilters> {
  fetchFn: (params: {
    page: number;
    pageSize: number;
    search: string;
    sortBy: string;
    sortDirection: 'asc' | 'desc';
    filters: TFilters;
  }) => Promise<{
    data: unknown[];
    pagination: PaginationMeta;
    stats?: Record<string, number>;
  }>;
  filters: TFilters;
  defaultSortBy: string;
  defaultSortDirection?: 'asc' | 'desc';
  searchDebounceMs?: number;
  initialPage?: number;
  initialPageSize?: number;
  initialSearch?: string;
  initialSortBy?: string;
  initialSortDirection?: 'asc' | 'desc';
  /** When true, sort state is persisted in URL search params (sort, dir) */
  urlSort?: boolean;
}

interface UsePaginatedListResult<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  pagination: PaginationMeta;
  stats: Record<string, number>;
  page: number;
  pageSize: number;
  search: string;
  sortBy: string;
  sortDirection: 'asc' | 'desc';
  setPage: (p: number) => void;
  setPageSize: (ps: number) => void;
  setSearch: (s: string) => void;
  handleSort: (field: string) => void;
  refetch: () => void;
}

const DEFAULT_PAGINATION: PaginationMeta = {
  page: 1,
  page_size: 25,
  total_count: 0,
  total_pages: 0,
};

export function usePaginatedList<T, TFilters>(
  options: UsePaginatedListOptions<TFilters>
): UsePaginatedListResult<T> {
  const {
    fetchFn,
    filters,
    defaultSortBy,
    defaultSortDirection = 'desc',
    searchDebounceMs = 300,
    urlSort = false,
  } = options;

  const [searchParams, setSearchParams] = urlSort ? useSearchParams() : [null, null];

  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>(DEFAULT_PAGINATION);
  const [stats, setStats] = useState<Record<string, number>>({});

  const [page, setPage] = useState(options.initialPage ?? 1);
  const [pageSize, setPageSizeState] = useState(options.initialPageSize ?? 25);
  const [search, setSearchState] = useState(options.initialSearch ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(options.initialSearch ?? '');
  const [localSortBy, setLocalSortBy] = useState(options.initialSortBy ?? defaultSortBy);
  const [localSortDir, setLocalSortDir] = useState<'asc' | 'desc'>(options.initialSortDirection ?? defaultSortDirection);

  const sortBy = urlSort && searchParams ? (searchParams.get('sort') || defaultSortBy) : localSortBy;
  const sortDirection = urlSort && searchParams ? ((searchParams.get('dir') as 'asc' | 'desc') || defaultSortDirection) : localSortDir;

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchCounterRef = useRef(0);

  // Debounce search input
  useEffect(() => {
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, searchDebounceMs);

    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [search, searchDebounceMs]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Reset page to 1 when filters change
  const filtersKey = JSON.stringify(filters);
  useEffect(() => {
    setPage(1);
  }, [filtersKey]);

  // Fetch data
  const fetchData = useCallback(async () => {
    const fetchId = ++fetchCounterRef.current;
    setLoading(true);
    setError(null);

    try {
      const result = await fetchFn({
        page,
        pageSize,
        search: debouncedSearch,
        sortBy,
        sortDirection,
        filters,
      });

      // Only apply result if this is still the latest fetch
      if (fetchId !== fetchCounterRef.current) return;

      setData(result.data as T[]);
      setPagination(result.pagination);
      setStats(result.stats ?? {});
    } catch (err) {
      if (fetchId !== fetchCounterRef.current) return;

      const message =
        err instanceof Error ? err.message : 'An unexpected error occurred';
      setError(message);
    } finally {
      if (fetchId === fetchCounterRef.current) {
        setLoading(false);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, debouncedSearch, sortBy, sortDirection, filtersKey]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const setPageSize = useCallback((ps: number) => {
    setPageSizeState(ps);
    setPage(1);
  }, []);

  const setSearch = useCallback((s: string) => {
    setSearchState(s);
  }, []);

  const handleSort = useCallback(
    (field: string) => {
      const newDir = field === sortBy ? (sortDirection === 'asc' ? 'desc' : 'asc') : 'desc';
      if (urlSort && setSearchParams) {
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.set('sort', field);
          next.set('dir', newDir);
          return next;
        });
      } else {
        if (field === sortBy) {
          setLocalSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
          setLocalSortBy(field);
          setLocalSortDir('desc');
        }
      }
      setPage(1);
    },
    [sortBy, sortDirection, urlSort, setSearchParams]
  );

  const refetch = useCallback(() => {
    void fetchData();
  }, [fetchData]);

  return {
    data,
    loading,
    error,
    pagination,
    stats,
    page,
    pageSize,
    search,
    sortBy,
    sortDirection,
    setPage,
    setPageSize,
    setSearch,
    handleSort,
    refetch,
  };
}
