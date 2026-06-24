import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCurrency } from '../context/CurrencyContext';
import { useBillingInterval } from '../context/BillingIntervalContext';
import { getProductStatsList } from '../api/analytics';
import { usePaginatedList } from '../hooks/usePaginatedList';
import Pagination from '../components/Pagination';

interface ProductWithStats {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  active_customers: number;
  trialing_customers: number;
  total_customers: number;
  mrr: number;
}

interface ProdFilters {
  currency: 'usd' | 'inr';
  billingInterval: string;
}

export default function Products() {
  const navigate = useNavigate();
  const { formatAmount, currencyLower } = useCurrency();
  const { billingInterval } = useBillingInterval();

  const filters = useMemo<ProdFilters>(
    () => ({ currency: currencyLower, billingInterval }),
    [currencyLower, billingInterval]
  );

  const fetchFn = useCallback(
    async (params: {
      page: number;
      pageSize: number;
      search: string;
      sortBy: string;
      sortDirection: 'asc' | 'desc';
      filters: ProdFilters;
    }) => {
      return getProductStatsList({
        page: params.page,
        pageSize: params.pageSize,
        search: params.search,
        sortBy: params.sortBy,
        sortDirection: params.sortDirection,
        currency: params.filters.currency,
        billingInterval: params.filters.billingInterval as 'all' | 'monthly' | 'half_yearly' | 'yearly',
      });
    },
    []
  );

  const {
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
  } = usePaginatedList<ProductWithStats, ProdFilters>({
    fetchFn,
    filters,
    defaultSortBy: 'total_customers',
    defaultSortDirection: 'desc',
  });

  const SortIcon = ({ field }: { field: string }) => {
    if (sortBy !== field) {
      return (
        <svg className="w-4 h-4 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      );
    }
    return sortDirection === 'asc' ? (
      <svg className="w-4 h-4 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    ) : (
      <svg className="w-4 h-4 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    );
  };

  if (loading && data.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading products...</p>
        </div>
      </div>
    );
  }

  if (error && data.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button onClick={refetch} className="px-4 py-2 bg-primary-500 text-white rounded-lg">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-neutral-100">Products</h1>
        <p className="text-neutral-600 dark:text-neutral-400 mt-1">Manage your products and view customer distribution</p>
      </div>

      {/* Search & Stats */}
      <div className="card-light p-4 mb-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="relative">
            <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 pr-4 py-2 border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 w-64"
            />
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div className="px-3 py-1 bg-neutral-100 dark:bg-neutral-800 rounded-full">
              <span className="text-neutral-500">Total Products:</span>{' '}
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">{(stats.total_products ?? 0).toLocaleString()}</span>
            </div>
            {loading && (
              <div className="w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
            )}
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="card-light overflow-hidden">
        <table className="w-full border-collapse border border-neutral-200 dark:border-neutral-700">
          <thead>
            <tr className="bg-neutral-50 dark:bg-neutral-800/50 border-b border-neutral-200 dark:border-neutral-700">
              <th className="border border-neutral-200 dark:border-neutral-700 text-left px-4 py-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700/50" onClick={() => handleSort('name')}>
                <div className="flex items-center gap-2">Product Name <SortIcon field="name" /></div>
              </th>
              <th className="border border-neutral-200 dark:border-neutral-700 text-center px-4 py-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700/50" onClick={() => handleSort('active_customers')}>
                <div className="flex items-center justify-center gap-2">Paying <SortIcon field="active_customers" /></div>
              </th>
              <th className="border border-neutral-200 dark:border-neutral-700 text-center px-4 py-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700/50" onClick={() => handleSort('trialing_customers')}>
                <div className="flex items-center justify-center gap-2">Trialing <SortIcon field="trialing_customers" /></div>
              </th>
              <th className="border border-neutral-200 dark:border-neutral-700 text-center px-4 py-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700/50" onClick={() => handleSort('total_customers')}>
                <div className="flex items-center justify-center gap-2">Total <SortIcon field="total_customers" /></div>
              </th>
              <th className="border border-neutral-200 dark:border-neutral-700 text-right px-4 py-3 text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700/50" onClick={() => handleSort('mrr')}>
                <div className="flex items-center justify-end gap-2">MRR <SortIcon field="mrr" /></div>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((product) => (
              <tr key={product.id} className="even:bg-neutral-50/70 dark:even:bg-neutral-800/30 hover:bg-neutral-50 dark:hover:bg-neutral-700/30 transition-colors">
                <td className="border border-neutral-200 dark:border-neutral-700/50 px-4 py-3">
                  <div>
                    <div className="font-medium text-neutral-900 dark:text-neutral-100">{product.name}</div>
                    {product.description && (
                      <div className="text-sm text-neutral-500 truncate max-w-md">{product.description}</div>
                    )}
                  </div>
                </td>
                <td className="border border-neutral-200 dark:border-neutral-700/50 px-4 py-3 text-center">
                  {product.active_customers > 0 ? (
                    <button
                      onClick={() => navigate(`/products/${product.id}/customers?status=active`)}
                      className="inline-flex items-center justify-center min-w-[3rem] px-3 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-full font-semibold hover:bg-emerald-200 dark:hover:bg-emerald-900/50 transition-colors"
                    >
                      {product.active_customers}
                    </button>
                  ) : (
                    <span className="text-neutral-400">0</span>
                  )}
                </td>
                <td className="border border-neutral-200 dark:border-neutral-700/50 px-4 py-3 text-center">
                  {product.trialing_customers > 0 ? (
                    <button
                      onClick={() => navigate(`/products/${product.id}/customers?status=trialing`)}
                      className="inline-flex items-center justify-center min-w-[3rem] px-3 py-1 bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400 rounded-full font-semibold hover:bg-primary-200 dark:hover:bg-primary-900/50 transition-colors"
                    >
                      {product.trialing_customers}
                    </button>
                  ) : (
                    <span className="text-neutral-400">0</span>
                  )}
                </td>
                <td className="border border-neutral-200 dark:border-neutral-700/50 px-4 py-3 text-center">
                  {product.total_customers > 0 ? (
                    <button
                      onClick={() => navigate(`/products/${product.id}/customers`)}
                      className="inline-flex items-center justify-center min-w-[3rem] px-3 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded-full font-semibold hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors"
                    >
                      {product.total_customers}
                    </button>
                  ) : (
                    <span className="text-neutral-400">0</span>
                  )}
                </td>
                <td className="border border-neutral-200 dark:border-neutral-700/50 px-4 py-3 text-right font-semibold text-neutral-900 dark:text-neutral-100">
                  {product.mrr > 0 ? formatAmount(product.mrr) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {data.length === 0 && !loading && (
          <div className="text-center py-12">
            <svg className="w-12 h-12 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
            <p className="text-neutral-500">
              {search ? 'No products match your search' : 'No products found'}
            </p>
          </div>
        )}
      </div>

      <Pagination
        page={page}
        pageSize={pageSize}
        totalCount={pagination.total_count}
        totalPages={pagination.total_pages}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
