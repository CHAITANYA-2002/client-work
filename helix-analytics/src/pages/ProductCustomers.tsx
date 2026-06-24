import { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useCurrency } from '../context/CurrencyContext';
import { useBillingInterval } from '../context/BillingIntervalContext';

interface Customer {
  id: string;
  name: string | null;
  email: string | null;
  status: string;
  subscription_id: string;
  price_amount: number;
  price_currency: string;
  current_period_end: string;
  trial_end: string | null;
  created: string;
}

interface ProductInfo {
  id: string;
  name: string;
}

export default function ProductCustomers() {
  const { productId } = useParams<{ productId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const statusFilter = searchParams.get('status') || 'all';
  const { formatAmount, currencyLower } = useCurrency();
  const { billingInterval } = useBillingInterval();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [product, setProduct] = useState<ProductInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, [productId, statusFilter, currencyLower, billingInterval]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }
      params.append('currency', currencyLower);
      if (billingInterval !== 'all') {
        params.append('billing_interval', billingInterval);
      }
      const response = await api.get(`/analytics/products/${productId}/customers?${params.toString()}`);
      setCustomers(response.data.data.customers || []);
      setProduct(response.data.data.product || null);
      setError(null);
    } catch (err) {
      console.error('Failed to fetch customers:', err);
      setError('Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      active: 'bg-emerald-100 text-emerald-700',
      trialing: 'bg-primary-100 text-primary-700',
      past_due: 'bg-red-100 text-red-700',
      canceled: 'bg-neutral-100 text-neutral-700',
    };
    return styles[status] || 'bg-neutral-100 text-neutral-700';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading customers...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button onClick={fetchData} className="px-4 py-2 bg-primary-500 text-white rounded-lg">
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
        <button 
          onClick={() => navigate('/products')}
          className="flex items-center gap-2 text-neutral-600 hover:text-neutral-900 mb-4"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Products
        </button>
        <h1 className="text-2xl font-bold text-neutral-900">
          {product?.name || 'Product'} - Customers
        </h1>
        <p className="text-neutral-600 mt-1">
          {customers.length} customer{customers.length !== 1 ? 's' : ''} 
          {statusFilter !== 'all' && ` (${statusFilter})`}
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="card-light p-1 mb-6 inline-flex gap-1">
        {['all', 'active', 'trialing'].map((status) => (
          <button
            key={status}
            onClick={() => navigate(`/products/${productId}/customers${status !== 'all' ? `?status=${status}` : ''}`)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              statusFilter === status 
                ? 'bg-primary-400 text-white' 
                : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {/* Customers Table */}
      <div className="card-light overflow-hidden">
        <table className="w-full border-collapse border border-neutral-300">
          <thead>
            <tr className="bg-neutral-100 border-b border-neutral-300">
              <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                Customer
              </th>
              <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                Status
              </th>
              <th className="border border-neutral-300 text-right px-4 py-3 text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                Price
              </th>
              <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                Period End
              </th>
              <th className="border border-neutral-300 text-left px-4 py-3 text-xs font-semibold text-neutral-600 uppercase tracking-wider">
                Customer Since
              </th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <tr key={customer.subscription_id} className="even:bg-neutral-50/70 hover:bg-primary-50 transition-colors">
                <td className="border border-neutral-200 px-4 py-3">
                  <div>
                    <div className="font-medium text-neutral-900">
                      {customer.name || 'No Name'}
                    </div>
                    <div className="text-sm text-neutral-500">
                      {customer.email || 'No Email'}
                    </div>
                  </div>
                </td>
                <td className="border border-neutral-200 px-4 py-3">
                  <span className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${getStatusBadge(customer.status)}`}>
                    {customer.status}
                  </span>
                  {customer.trial_end && customer.status === 'trialing' && (
                    <div className="text-xs text-neutral-500 mt-1">
                      Trial ends {formatDate(customer.trial_end)}
                    </div>
                  )}
                </td>
                <td className="border border-neutral-200 px-4 py-3 text-right font-semibold text-neutral-900">
                  {formatAmount(customer.price_amount)}
                  <span className="text-xs text-neutral-400 font-normal">/mo</span>
                </td>
                <td className="border border-neutral-200 px-4 py-3 text-neutral-600">
                  {formatDate(customer.current_period_end)}
                </td>
                <td className="border border-neutral-200 px-4 py-3 text-neutral-600">
                  {formatDate(customer.created)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        
        {customers.length === 0 && (
          <div className="text-center py-12">
            <svg className="w-12 h-12 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <p className="text-neutral-500">No customers found</p>
          </div>
        )}
      </div>
    </div>
  );
}
