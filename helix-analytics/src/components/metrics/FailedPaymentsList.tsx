import { Link } from 'react-router-dom';

interface FailedPayment {
  id: string;
  amount: number;
  currency: string;
  customer_email: string | null;
  customer_name: string | null;
  failure_message: string | null;
  created: string;
  status: string;
}

interface FailedPaymentsListProps {
  payments: FailedPayment[];
  loading?: boolean;
  formatAmount: (amount: number) => string;
}

export function FailedPaymentsList({
  payments,
  loading = false,
  formatAmount,
}: FailedPaymentsListProps) {
  if (loading) {
    return (
      <div className="card-light p-5 h-full">
        <div className="animate-pulse">
          <div className="h-4 bg-neutral-200 rounded w-32 mb-5"></div>
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-1">
                <div className="h-4 bg-neutral-200 rounded w-16"></div>
                <div className="h-3 bg-neutral-200 rounded w-40"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card-light p-5 h-full flex flex-col">
      <h3 className="text-sm font-medium text-neutral-500 mb-4">Failed payments</h3>

      {payments.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-neutral-400">No failed payments</p>
        </div>
      ) : (
        <div className="space-y-4 flex-1">
          {payments.slice(0, 4).map((payment) => (
            <div key={payment.id} className="flex items-start justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-neutral-900">
                  {formatAmount(payment.amount)}
                </p>
                <p className="text-xs text-neutral-500 truncate mt-0.5">
                  {new Date(payment.created).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  {payment.customer_email && ` \u00B7 ${payment.customer_email}`}
                </p>
              </div>
              <span
                className={`ml-2 flex-shrink-0 px-2 py-0.5 text-xs font-medium rounded-full ${
                  payment.status === 'failed'
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {payment.status === 'failed' ? 'Failed' : 'Canceled'}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* View all link */}
      <div className="mt-4 pt-3 border-t border-neutral-100 text-right">
        <Link
          to="/subscriptions"
          className="text-sm text-neutral-500 hover:text-neutral-700 font-medium"
        >
          View all
        </Link>
      </div>
    </div>
  );
}
