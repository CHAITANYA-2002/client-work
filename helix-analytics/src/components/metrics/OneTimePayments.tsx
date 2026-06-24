import { useState } from 'react';
import { useCurrency } from '../../context/CurrencyContext';
import type { OneTimePaymentsSummary } from '../../types';

interface OneTimePaymentsProps {
  data: OneTimePaymentsSummary | null;
  loading: boolean;
  title?: string;
}

export function OneTimePayments({ data, loading, title = 'One-Time Payments' }: OneTimePaymentsProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [sortField, setSortField] = useState<'paid_at' | 'amount'>('paid_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const { currency } = useCurrency();

  const formatCurrency = (amountInCents: number, originalCurrency?: string) => {
    const curr = originalCurrency?.toUpperCase() || currency;
    const amount = amountInCents / 100;
    
    if (curr === 'USD') {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(amount);
    } else {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(amount);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const handleSort = (field: 'paid_at' | 'amount') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const sortedPayments = [...(data?.payments || [])].sort((a, b) => {
    const direction = sortDirection === 'asc' ? 1 : -1;
    if (sortField === 'paid_at') {
      return direction * (new Date(a.paid_at).getTime() - new Date(b.paid_at).getTime());
    }
    return direction * (a.amount - b.amount);
  });

  const SortIcon = ({ field }: { field: 'paid_at' | 'amount' }) => {
    if (sortField !== field) {
      return (
        <svg className="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      );
    }
    return (
      <svg className={`w-4 h-4 text-primary-500 ${sortDirection === 'asc' ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    );
  };

  if (loading) {
    return (
      <div className="card-light p-6">
        <div className="animate-pulse">
          <div className="h-6 w-48 bg-neutral-200 rounded mb-4" />
          <div className="h-16 bg-neutral-100 rounded" />
        </div>
      </div>
    );
  }

  const hasPayments = data && data.payments.length > 0;

  return (
    <div className="card-light overflow-hidden">
      {/* Header - always visible */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-6 flex items-center justify-between hover:bg-neutral-50 transition-colors"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-100 to-purple-50 flex items-center justify-center">
            <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <div className="text-left">
            <h3 className="text-lg font-semibold text-neutral-900">{title}</h3>
            <p className="text-sm text-neutral-500">
              {hasPayments 
                ? `${data.total_count} payment${data.total_count !== 1 ? 's' : ''} in period`
                : 'No one-time payments in this period'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {hasPayments && (
            <div className="text-right">
              <p className="text-2xl font-bold text-neutral-900">
                {formatCurrency(data.total_amount, data.currency)}
              </p>
              <p className="text-xs text-neutral-500">Total</p>
            </div>
          )}
          <svg 
            className={`w-5 h-5 text-neutral-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && hasPayments && (
        <div className="border-t border-neutral-100">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 border-b border-neutral-300">
                  <th
                    className="border border-neutral-300 px-4 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider cursor-pointer hover:bg-neutral-200"
                    onClick={() => handleSort('paid_at')}
                  >
                    <div className="flex items-center gap-1">
                      Date
                      <SortIcon field="paid_at" />
                    </div>
                  </th>
                  <th className="border border-neutral-300 px-4 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                    Customer
                  </th>
                  <th className="border border-neutral-300 px-4 py-3 text-left text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                    Description
                  </th>
                  <th
                    className="border border-neutral-300 px-4 py-3 text-right text-xs font-semibold text-neutral-600 uppercase tracking-wider cursor-pointer hover:bg-neutral-200"
                    onClick={() => handleSort('amount')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      Amount
                      <SortIcon field="amount" />
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedPayments.map((payment) => (
                  <tr key={payment.id} className="even:bg-neutral-50/70 hover:bg-primary-50 transition-colors">
                    <td className="border border-neutral-200 px-4 py-3 whitespace-nowrap text-sm text-neutral-600">
                      {formatDate(payment.paid_at)}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 whitespace-nowrap">
                      <div>
                        <p className="text-sm font-medium text-neutral-900">
                          {payment.customer_name || 'Unknown'}
                        </p>
                        <p className="text-xs text-neutral-500">
                          {payment.customer_email || '-'}
                        </p>
                      </div>
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 text-sm text-neutral-600 max-w-xs truncate">
                      {payment.description || 'One-time charge'}
                    </td>
                    <td className="border border-neutral-200 px-4 py-3 whitespace-nowrap text-sm font-medium text-neutral-900 text-right">
                      {formatCurrency(payment.amount, payment.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Empty state when expanded */}
      {isExpanded && !hasPayments && (
        <div className="border-t border-neutral-100 p-8 text-center">
          <div className="w-16 h-16 mx-auto rounded-full bg-neutral-100 flex items-center justify-center mb-4">
            <svg className="w-8 h-8 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
            </svg>
          </div>
          <p className="text-neutral-600">No one-time payments found in the selected period.</p>
          <p className="text-sm text-neutral-500 mt-1">
            One-time payments include extra API calls and ad-hoc charges.
          </p>
        </div>
      )}
    </div>
  );
}
