import { Link } from 'react-router-dom';

interface TopCustomer {
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  total_spend: number;
}

interface TopCustomersListProps {
  customers: TopCustomer[];
  loading?: boolean;
  formatAmount: (amount: number) => string;
  periodMode: 'all_time' | 'this_period';
  onPeriodToggle: (mode: 'all_time' | 'this_period') => void;
}

export function TopCustomersList({
  customers,
  loading = false,
  formatAmount,
  periodMode,
  onPeriodToggle,
}: TopCustomersListProps) {
  if (loading) {
    return (
      <div className="card-light p-5 h-full">
        <div className="animate-pulse">
          <div className="h-4 bg-neutral-200 rounded w-40 mb-5"></div>
          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex justify-between">
                <div>
                  <div className="h-4 bg-neutral-200 rounded w-32 mb-1"></div>
                  <div className="h-3 bg-neutral-200 rounded w-40"></div>
                </div>
                <div className="h-4 bg-neutral-200 rounded w-20"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card-light p-5 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-neutral-500">Top customers by spend</h3>
        <button
          onClick={() =>
            onPeriodToggle(periodMode === 'all_time' ? 'this_period' : 'all_time')
          }
          className="text-xs font-medium text-neutral-500 hover:text-neutral-700 px-2 py-1 rounded-lg hover:bg-neutral-100 transition-colors"
        >
          {periodMode === 'all_time' ? 'All time' : 'This period'}
        </button>
      </div>

      {/* Customer List */}
      {customers.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-neutral-400">No customer data</p>
        </div>
      ) : (
        <div className="space-y-3 flex-1">
          {customers.slice(0, 5).map((customer) => (
            <div key={customer.customer_id} className="flex items-center justify-between">
              <div className="min-w-0 flex-1 mr-3">
                <p className="text-sm font-semibold text-neutral-900 truncate">
                  {customer.customer_name || 'Unnamed'}
                </p>
                <p className="text-xs text-neutral-500 truncate">
                  {customer.customer_email || customer.customer_id}
                </p>
              </div>
              <span className="text-sm font-semibold text-neutral-900 flex-shrink-0">
                {formatAmount(customer.total_spend)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* View all link */}
      <div className="mt-4 pt-3 border-t border-neutral-100 text-right">
        <Link
          to="/customers"
          className="text-sm text-neutral-500 hover:text-neutral-700 font-medium"
        >
          View all
        </Link>
      </div>
    </div>
  );
}
