import { Component, ErrorInfo, ReactNode, Suspense, lazy } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { CurrencyProvider } from './context/CurrencyContext';
import { BillingIntervalProvider } from './context/BillingIntervalContext';
import { DashboardFiltersProvider } from './context/DashboardFiltersContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';

// Lazy load pages
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Products = lazy(() => import('./pages/Products'));
const ProductCustomers = lazy(() => import('./pages/ProductCustomers'));
const Customers = lazy(() => import('./pages/Customers'));
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
const SyncHistory = lazy(() => import('./pages/SyncHistory'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Login = lazy(() => import('./pages/Login'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Users = lazy(() => import('./pages/Users'));
const LiveChat = lazy(() => import('./pages/LiveChat'));
const DailyOps = lazy(() => import('./pages/DailyOps'));
const CustomerDetail = lazy(() => import('./pages/CustomerDetail'));
const Cases = lazy(() => import('./pages/Cases'));
const Activities = lazy(() => import('./pages/Activities'));
const Email = lazy(() => import('./pages/Email'));
const TriggerMasters = lazy(() => import('./pages/TriggerMasters'));
const Trials = lazy(() => import('./pages/Trials'));
const TrialDetail = lazy(() => import('./pages/TrialDetail'));
const Leads = lazy(() => import('./pages/Leads'));
const PipelineDemo = lazy(() => import('./pages/PipelineDemo'));

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('App Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-8" style={{background: '#fff'}}>
          <div className="bg-white p-8 rounded-xl shadow-lg max-w-2xl border border-red-200">
            <h1 className="text-2xl font-bold text-red-600 mb-4">Something went wrong</h1>
            <pre className="bg-gray-100 p-4 rounded text-sm overflow-auto text-red-800 max-h-96">
              {this.state.error?.message}
              {'\n\n'}
              {this.state.error?.stack}
            </pre>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function LoadingSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-primary-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-neutral-600">Loading...</p>
      </div>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
        <AuthProvider>
          <CurrencyProvider>
            <BillingIntervalProvider>
              <HashRouter>
                <DashboardFiltersProvider>
                <Suspense fallback={<LoadingSpinner />}>
                  <Routes>
                    {/* Public routes */}
                    <Route path="/login" element={<Login />} />
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />

                    {/* Protected routes */}
                    <Route path="/*" element={
                      <ProtectedRoute>
                        <Layout>
                          <Suspense fallback={<LoadingSpinner />}>
                            <Routes>
                              <Route path="/" element={<Dashboard />} />
                              <Route path="/products" element={<Products />} />
                              <Route path="/products/:productId/customers" element={<ProductCustomers />} />
                              <Route path="/subscriptions" element={<Subscriptions />} />
                              <Route path="/leads" element={<Leads />} />
                              <Route path="/pipeline-demo" element={<PipelineDemo />} />
                              <Route path="/trials" element={<Trials />} />
                              <Route path="/trials/:subscriptionId" element={<TrialDetail />} />
                              <Route path="/customers/:contactId" element={<CustomerDetail />} />
                              <Route path="/customers" element={<Customers />} />
                              <Route path="/invoices" element={<Invoices />} />
                              <Route path="/daily-ops" element={<DailyOps />} />
                              <Route path="/cases" element={<Cases />} />
                              <Route path="/activities" element={<Activities />} />
                              <Route path="/email" element={<Email />} />
                              <Route path="/email/:emailId" element={<Email />} />
                              <Route path="/live-chat" element={<LiveChat />} />
                              <Route path="/sync" element={<SyncHistory />} />
                              <Route path="/trigger-masters" element={<TriggerMasters />} />
                              <Route path="/users" element={<Users />} />
                            </Routes>
                          </Suspense>
                        </Layout>
                      </ProtectedRoute>
                    } />
                  </Routes>
                </Suspense>
                </DashboardFiltersProvider>
              </HashRouter>
            </BillingIntervalProvider>
          </CurrencyProvider>
        </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
