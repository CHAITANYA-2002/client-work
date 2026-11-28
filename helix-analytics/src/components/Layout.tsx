import { ReactNode, useState, useCallback, useEffect, useRef, FormEvent } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useCurrency } from '../context/CurrencyContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useHealth } from '../hooks/useAnalytics';
import { triggerActiveSync } from '../api/analytics';
import { changePassword } from '../api/auth';
import { searchContacts, getLeadCounts, type SearchContactResult } from '../api/crm';
import { IntervalToggle } from './filters/IntervalToggle';
import { DateRangePicker } from './filters/DateRangePicker';
import { GranularityToggle } from './filters/GranularityToggle';
import { CompareToggle } from './filters/CompareToggle';
import ThemeSettings from './ThemeSettings';
import Logo from './Logo';
import CommandPalette from './CommandPalette';
import { useToast } from '../context/ToastContext';

interface LayoutProps {
  children: ReactNode;
}

interface NavLinkItem {
  type: 'link';
  path: string;
  label: string;
  adminOnly?: boolean;
}

interface NavDropdownChild {
  path: string;
  label: string;
  adminOnly?: boolean;
}

interface NavDropdownItem {
  type: 'dropdown';
  label: string;
  id: string;
  children: NavDropdownChild[];
}

type NavItem = NavLinkItem | NavDropdownItem;

const navConfig: NavItem[] = [
  { type: 'link', path: '/', label: 'Dashboard' },
  { type: 'link', path: '/customers', label: 'Customers' },
  { type: 'link', path: '/leads', label: 'Leads' },
  { type: 'link', path: '/pipeline-demo', label: 'Pipeline Demo', adminOnly: true },
  {
    type: 'dropdown',
    label: 'Revenue',
    id: 'revenue',
    children: [
      { path: '/subscriptions', label: 'Subscriptions' },
      { path: '/trials', label: 'Trial Pipeline' },
      { path: '/products', label: 'Products' },
      { path: '/invoices', label: 'Invoices' },
    ],
  },
  { type: 'link', path: '/email', label: 'Email' },
  { type: 'link', path: '/live-chat', label: 'Live Chat' },
  {
    type: 'dropdown',
    label: 'Operations',
    id: 'operations',
    children: [
      { path: '/daily-ops', label: 'Daily Ops' },
      { path: '/cases', label: 'Cases' },
      { path: '/activities', label: 'Activities' },
      { path: '/sync', label: 'Sync' },
      { path: '/trigger-masters', label: 'Trigger Masters', adminOnly: true },
      { path: '/users', label: 'Users', adminOnly: true },
    ],
  },
];

function formatRelativeTime(isoString: string | undefined): string {
  if (!isoString) return 'Unknown';
  const diff = Date.now() - new Date(isoString).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { currency, setCurrency } = useCurrency();
  const { user, logout } = useAuth();
  const { isDark, toggleDarkMode } = useTheme();
  const { toast } = useToast();
  const { data: health, loading: healthLoading, refetch: refetchHealth } = useHealth();
  const [isSyncing, setIsSyncing] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);
  const [showThemeSettings, setShowThemeSettings] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);

  // ── Lead count badge (polled) ──
  const [leadCount, setLeadCount] = useState(0);
  useEffect(() => {
    let active = true;
    const tick = () => {
      getLeadCounts()
        .then((c) => { if (active) setLeadCount(c.total); })
        .catch(() => undefined);
    };
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => { active = false; window.clearInterval(id); };
  }, []);

  // ── Global Search State ──
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchContactResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchIndex, setSearchIndex] = useState(-1);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const isDashboard = location.pathname === '/';

  // Sales_lite users have no access to the Dashboard page (aggregate revenue).
  // Bounce them to /leads if they land on /.
  useEffect(() => {
    if (user?.role === 'sales_lite' && location.pathname === '/') {
      navigate('/leads', { replace: true });
    }
  }, [user?.role, location.pathname, navigate]);

  const toggleDropdown = useCallback((id: string) => {
    setOpenDropdown((prev) => (prev === id ? null : id));
    setShowUserMenu(false);
  }, []);

  const closeDropdowns = useCallback(() => {
    setOpenDropdown(null);
  }, []);

  // Close dropdowns on route change
  useEffect(() => {
    setOpenDropdown(null);
  }, [location.pathname]);

  // Close dropdowns on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setCmdOpen((o) => !o);
        return;
      }
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ── Global Search Logic ──
  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
    setSearchIndex(-1);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value.trim()) {
      setSearchResults([]);
      setSearchOpen(false);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    setSearchOpen(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const results = await searchContacts(value);
        setSearchResults(results);
      } catch {
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 200);
  }, []);

  const handleSearchSelect = useCallback((contactId: number) => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchOpen(false);
    setSearchIndex(-1);
    navigate(`/customers/${contactId}`);
  }, [navigate]);

  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (!searchOpen || searchResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSearchIndex(prev => (prev < searchResults.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSearchIndex(prev => (prev > 0 ? prev - 1 : searchResults.length - 1));
    } else if (e.key === 'Enter' && searchIndex >= 0) {
      e.preventDefault();
      handleSearchSelect(searchResults[searchIndex].id);
    }
  }, [searchOpen, searchResults, searchIndex, handleSearchSelect]);

  // Close search on click outside
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Close search on route change
  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
  }, [location.pathname]);

  const handleManualSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      await triggerActiveSync();
      refetchHealth();
      toast('Latest data synced');
    } catch (err) {
      toast('Sync failed', 'error');
      console.error('Manual sync failed:', err);
    } finally {
      setIsSyncing(false);
    }
  }, [refetchHealth]);

  const handleChangePassword = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');
    setPwdLoading(true);
    try {
      await changePassword(currentPwd, newPwd);
      setPwdSuccess('Password changed successfully');
      setCurrentPwd('');
      setNewPwd('');
      setTimeout(() => {
        setShowPasswordModal(false);
        setPwdSuccess('');
      }, 1500);
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setPwdLoading(false);
    }
  }, [currentPwd, newPwd]);

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 z-50 transition-colors">
        {/* Row 1: Logo + Nav + Currency/Sync/User */}
        <div className="max-w-[1600px] mx-auto px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-y-2">
            {/* Logo */}
            <NavLink to="/" className="flex items-center" aria-label="Helix home">
              <Logo size="md" />
            </NavLink>

            {/* Navigation */}
            <nav className="flex flex-wrap items-center gap-1">
              {!!openDropdown && (
                <div className="fixed inset-0 z-40" onClick={closeDropdowns} />
              )}

              {navConfig.map((item) => {
                // Hide Dashboard link for sales_lite users (they cannot see aggregate revenue)
                if (item.type === 'link' && item.path === '/' && user?.role === 'sales_lite') {
                  return null;
                }
                // Hide admin-only top-level links from non-super_admins.
                // Exception: Pipeline Demo is also visible to sales_lite.
                if (item.type === 'link' && item.adminOnly && user?.role !== 'super_admin') {
                  const allowSalesLite = item.path === '/pipeline-demo' && user?.role === 'sales_lite';
                  if (!allowSalesLite) return null;
                }
                if (item.type === 'link') {
                  const isActive = item.path === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.path);

                  const isLeads = item.path === '/leads';
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                        isActive
                          ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {item.label}
                      {isLeads && leadCount > 0 && (
                        <span className={`inline-flex items-center justify-center px-1.5 min-w-[1.25rem] h-4 rounded-full text-[10px] font-semibold tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white dark:bg-neutral-900/20 dark:text-neutral-900'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200'
                        }`} aria-label={`${leadCount} open leads`}>
                          {leadCount}
                        </span>
                      )}
                    </NavLink>
                  );
                }

                // Dropdown item
                const visibleChildren = item.children.filter(
                  (child) => !child.adminOnly || user?.role === 'super_admin'
                );
                if (visibleChildren.length === 0) return null;

                const isOpen = openDropdown === item.id;
                const isDropdownActive = visibleChildren.some((child) =>
                  location.pathname.startsWith(child.path)
                );

                return (
                  <div key={item.id} className="relative">
                    <button
                      onClick={() => toggleDropdown(item.id)}
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                      className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                        isDropdownActive || isOpen
                          ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {item.label}
                      <svg
                        className={`w-3 h-3 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {isOpen && (
                      <div className="absolute left-0 mt-1 w-48 bg-white dark:bg-neutral-900 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-800 z-50 py-1 animate-dropdown-in">
                        {visibleChildren.map((child) => {
                          const isChildActive = location.pathname.startsWith(child.path);
                          return (
                            <NavLink
                              key={child.path}
                              to={child.path}
                              className={`block px-4 py-2.5 text-sm transition-colors ${
                                isChildActive
                                  ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 font-medium'
                                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100'
                              }`}
                            >
                              {child.label}
                            </NavLink>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            {/* Global Search */}
            <div ref={searchRef} className="relative">
              <div className="relative">
                <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onFocus={() => { if (searchQuery.trim()) setSearchOpen(true); setOpenDropdown(null); setShowUserMenu(false); }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search contacts..."
                  className="w-44 focus:w-56 transition-all duration-200 pl-8 pr-3 py-1.5 text-sm bg-neutral-100 dark:bg-neutral-800 border border-transparent focus:border-neutral-300 dark:focus:border-neutral-600 rounded-lg text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-300 dark:focus:ring-neutral-600"
                />
                {searchLoading && (
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                    <div className="w-3.5 h-3.5 border-2 border-neutral-300 dark:border-neutral-600 border-t-neutral-600 dark:border-t-neutral-300 rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {searchOpen && (
                <div className="absolute left-0 right-0 mt-1 w-72 bg-white dark:bg-neutral-900 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-800 z-50 py-1 animate-dropdown-in">
                  {searchResults.length === 0 && !searchLoading ? (
                    <div className="px-4 py-3 text-sm text-neutral-400 dark:text-neutral-500 text-center">
                      No contacts found
                    </div>
                  ) : (
                    searchResults.map((contact, idx) => {
                      const initials = (contact.name || contact.email || '?')
                        .split(' ')
                        .map(w => w[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase();
                      return (
                        <button
                          key={contact.id}
                          onClick={() => handleSearchSelect(contact.id)}
                          onMouseEnter={() => setSearchIndex(idx)}
                          className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors ${
                            idx === searchIndex
                              ? 'bg-neutral-100 dark:bg-neutral-800'
                              : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300 flex items-center justify-center text-xs font-medium flex-shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                              {contact.name || 'Unnamed'}
                            </p>
                            {contact.email && (
                              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                                {contact.email}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Right side: Currency + Sync + User */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Currency Switcher */}
              {/* Command palette trigger */}
              <button
                onClick={() => setCmdOpen(true)}
                title="Command palette (Ctrl/⌘ K)"
                className="hidden md:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-sm text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <kbd className="text-[10px] font-semibold tracking-wide">⌘K</kbd>
              </button>

              <div className="flex items-center bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1">
                <button
                  onClick={() => setCurrency('USD')}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    currency === 'USD'
                      ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 shadow-sm'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                  }`}
                >
                  $ USD
                </button>
                <button
                  onClick={() => setCurrency('INR')}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    currency === 'INR'
                      ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 shadow-sm'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                  }`}
                >
                  ₹ INR
                </button>
              </div>

              <div className="flex items-center gap-2 text-sm">
                {healthLoading ? (
                  <>
                    <div className="w-2 h-2 bg-neutral-300 dark:bg-neutral-600 rounded-full animate-pulse"></div>
                    <span className="text-neutral-400">Checking...</span>
                  </>
                ) : (
                  <>
                    <div className={`w-2 h-2 rounded-full ${
                      health?.status === 'healthy'
                        ? 'bg-emerald-400'
                        : health?.status === 'degraded'
                        ? 'bg-primary-400'
                        : 'bg-rose-400'
                    }`}></div>
                    <span className="text-neutral-600 dark:text-neutral-400">
                      {health?.status === 'healthy'
                        ? `Synced ${formatRelativeTime(health.last_sync)}`
                        : health?.status === 'degraded'
                        ? `Delayed ${formatRelativeTime(health?.last_sync)}`
                        : 'Sync issue'}
                    </span>
                  </>
                )}
                <button
                  onClick={handleManualSync}
                  disabled={isSyncing}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
                  title="Trigger sync"
                >
                  <svg className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                </button>
              </div>

              {/* Dark Mode Toggle */}
              <button
                onClick={toggleDarkMode}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {isDark ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                  </svg>
                )}
              </button>

              {/* Theme Settings (super_admin only) */}
              {user?.role === 'super_admin' && (
                <button
                  onClick={() => setShowThemeSettings(true)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                  title="Theme settings"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
                  </svg>
                </button>
              )}

              {/* Divider */}
              <div className="w-px h-6 bg-neutral-200 dark:bg-neutral-700" />

              {/* User Menu */}
              {user && (
                <div className="relative">
                  <button
                    onClick={() => { setShowUserMenu(!showUserMenu); setOpenDropdown(null); }}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                  >
                    <div className="w-7 h-7 rounded-full bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 flex items-center justify-center text-xs font-medium">
                      {user.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-sm text-neutral-700 dark:text-neutral-300 hidden sm:inline">{user.name}</span>
                    <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {showUserMenu && (
                    <>
                      {/* Backdrop */}
                      <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />

                      {/* Dropdown */}
                      <div className="absolute right-0 mt-1 w-56 bg-white dark:bg-neutral-900 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-800 z-50 py-1">
                        <div className="px-3 py-2 border-b border-neutral-100 dark:border-neutral-800">
                          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">{user.name}</p>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">{user.email}</p>
                          <span className={`inline-flex items-center mt-1 px-1.5 py-0.5 rounded text-xs font-medium ${
                            user.role === 'super_admin'
                              ? 'bg-primary-100 text-primary-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}>
                            {user.role === 'super_admin' ? 'Super Admin' : 'Customer Support'}
                          </span>
                        </div>
                        <button
                          onClick={() => {
                            setShowUserMenu(false);
                            setShowPasswordModal(true);
                            setPwdError('');
                            setPwdSuccess('');
                            setCurrentPwd('');
                            setNewPwd('');
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                          </svg>
                          Change password
                        </button>
                        <button
                          onClick={() => {
                            setShowUserMenu(false);
                            logout();
                          }}
                          className="w-full text-left px-3 py-2 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                          </svg>
                          Sign out
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Dashboard filters — only on dashboard */}
        {isDashboard && (
          <div className="border-t border-neutral-100 dark:border-neutral-800">
            <div className="max-w-[1600px] mx-auto px-6 py-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <DateRangePicker />
                <GranularityToggle />
                <CompareToggle />
                <div className="hidden sm:block w-px h-6 bg-neutral-200 dark:bg-neutral-700" />
                <IntervalToggle />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      {/* Below lg, wide tables and boards scroll sideways inside main so the
          header and page never shift. Desktop keeps visible overflow for popovers. */}
      <main className="max-w-[1600px] mx-auto max-lg:overflow-x-auto">
        {children}
      </main>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <>
          <div className="fixed inset-0 bg-black/40 z-50" onClick={() => setShowPasswordModal(false)} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-neutral-900 rounded-xl shadow-xl w-full max-w-sm p-6 border border-transparent dark:border-neutral-800" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mb-4">Change Password</h3>

              {pwdError && (
                <div className="mb-3 p-2.5 bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-lg text-sm text-rose-700 dark:text-rose-400">
                  {pwdError}
                </div>
              )}

              {pwdSuccess && (
                <div className="mb-3 p-2.5 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 rounded-lg text-sm text-emerald-700 dark:text-emerald-400">
                  {pwdSuccess}
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">Current Password</label>
                  <input
                    type="password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-1">New Password</label>
                  <input
                    type="password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    required
                    minLength={8}
                    className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-sm bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent"
                    placeholder="Min 8 chars, uppercase, lowercase, number"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={pwdLoading}
                    className="flex-1 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors disabled:opacity-50"
                  >
                    {pwdLoading ? 'Updating...' : 'Update Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}

      {/* Theme Settings Modal */}
      <ThemeSettings
        open={showThemeSettings}
        onClose={() => setShowThemeSettings(false)}
      />

      {/* Global Command Palette (⌘K) */}
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
