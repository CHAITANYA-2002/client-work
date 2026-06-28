import { useState, useEffect, useRef, useMemo, useCallback, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { useAuth } from '../context/AuthContext';
import { searchContacts, type SearchContactResult } from '../api/crm';

interface CommandItem {
  id: string;
  label: string;
  section: 'Navigation' | 'Actions' | 'Customers';
  hint?: string;
  keywords?: string;
  icon: 'page' | 'bolt' | 'user' | 'theme' | 'money' | 'sync' | 'logout';
  perform: () => void;
}

const PAGES: { label: string; path: string; keywords?: string }[] = [
  { label: 'Dashboard', path: '/', keywords: 'overview home metrics kpi revenue' },
  { label: 'Customers', path: '/customers', keywords: 'contacts accounts' },
  { label: 'Leads', path: '/leads', keywords: 'prospects signups' },
  { label: 'Pipeline Demo', path: '/pipeline-demo', keywords: 'crm board funnel' },
  { label: 'Subscriptions', path: '/subscriptions', keywords: 'plans mrr recurring' },
  { label: 'Trial Pipeline', path: '/trials', keywords: 'trials activation' },
  { label: 'Products', path: '/products', keywords: 'apis plans' },
  { label: 'Invoices', path: '/invoices', keywords: 'billing payments' },
  { label: 'Email', path: '/email', keywords: 'inbox messages' },
  { label: 'Live Chat', path: '/live-chat', keywords: 'salesiq support' },
  { label: 'Daily Ops', path: '/daily-ops', keywords: 'operations queue' },
  { label: 'Cases', path: '/cases', keywords: 'tickets triggers' },
  { label: 'Activities', path: '/activities', keywords: 'timeline log' },
  { label: 'Sync Status', path: '/sync', keywords: 'health refresh' },
];

function Icon({ name }: { name: CommandItem['icon'] }) {
  const paths: Record<CommandItem['icon'], string> = {
    page: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    bolt: 'M13 10V3L4 14h7v7l9-11h-7z',
    user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
    theme: 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z',
    money: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V6m0 12v-2m0-8c1.11 0 2.08.402 2.599 1M12 8c-1.11 0-2.08.402-2.599 1',
    sync: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
    logout: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
  };
  return (
    <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={paths[name]} />
    </svg>
  );
}

export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { toggleDarkMode, isDark } = useTheme();
  const { currency, setCurrency } = useCurrency();
  const { logout } = useAuth();

  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState<SearchContactResult[]>([]);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  const run = useCallback((fn: () => void) => { onClose(); fn(); }, [onClose]);

  const staticItems = useMemo<CommandItem[]>(() => {
    const pages: CommandItem[] = PAGES.map((p): CommandItem => ({
      id: `nav-${p.path}`, label: p.label, section: 'Navigation', icon: 'page',
      keywords: p.keywords, hint: 'Go to', perform: () => run(() => navigate(p.path)),
    }));
    const actionList: CommandItem[] = [
      { id: 'act-theme', label: isDark ? 'Switch to light mode' : 'Switch to dark mode', section: 'Actions', icon: 'theme', keywords: 'theme dark light appearance', perform: () => run(toggleDarkMode) },
      { id: 'act-usd', label: 'Switch to USD pool', section: 'Actions', icon: 'money', keywords: 'currency dollar usd', perform: () => run(() => setCurrency('USD')) },
      { id: 'act-inr', label: 'Switch to INR pool', section: 'Actions', icon: 'money', keywords: 'currency rupee inr', perform: () => run(() => setCurrency('INR')) },
      { id: 'act-logout', label: 'Sign out', section: 'Actions', icon: 'logout', keywords: 'logout exit', perform: () => run(logout) },
    ];
    const actions = actionList.filter((a) => !(a.id === 'act-usd' && currency === 'USD') && !(a.id === 'act-inr' && currency === 'INR'));
    return [...pages, ...actions];
  }, [navigate, toggleDarkMode, isDark, setCurrency, currency, logout, run]);

  // Reset on open
  useEffect(() => {
    if (open) { setQuery(''); setContacts([]); setSelected(0); setTimeout(() => inputRef.current?.focus(), 30); }
  }, [open]);

  // Debounced contact search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) { setContacts([]); return; }
    debounceRef.current = setTimeout(() => {
      searchContacts(query).then(setContacts).catch(() => setContacts([]));
    }, 180);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  const q = query.trim().toLowerCase();
  const filteredStatic = q
    ? staticItems.filter((i) => `${i.label} ${i.keywords ?? ''}`.toLowerCase().includes(q))
    : staticItems;
  const contactItems: CommandItem[] = contacts.map((c) => ({
    id: `contact-${c.id}`, label: c.name || c.email || 'Unnamed', section: 'Customers', icon: 'user',
    hint: c.company || c.email || undefined, perform: () => run(() => navigate(`/customers/${c.id}`)),
  }));
  const items = [...filteredStatic, ...contactItems];

  useEffect(() => { setSelected(0); }, [query, contacts.length]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelected((s) => Math.min(s + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelected((s) => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); items[selected]?.perform(); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  if (!open) return null;

  // Group for rendering while keeping a flat index for selection.
  const sections: CommandItem['section'][] = ['Navigation', 'Actions', 'Customers'];
  let flatIndex = -1;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl bg-white dark:bg-neutral-900 rounded-2xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden animate-dropdown-in">
        {/* Search */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-neutral-100 dark:border-neutral-800">
          <svg className="w-5 h-5 text-neutral-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search pages, customers, actions…"
            className="flex-1 bg-transparent text-base text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none"
          />
          <kbd className="text-[10px] font-semibold text-neutral-400 bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded">ESC</kbd>
        </div>

        {/* Results */}
        <div className="max-h-[52vh] overflow-y-auto py-2">
          {items.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-neutral-400">No results for “{query}”</p>
          )}
          {sections.map((section) => {
            const secItems = items.filter((i) => i.section === section);
            if (secItems.length === 0) return null;
            return (
              <div key={section} className="mb-1">
                <p className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">{section}</p>
                {secItems.map((item) => {
                  flatIndex += 1;
                  const idx = flatIndex;
                  const isSel = idx === selected;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelected(idx)}
                      onClick={item.perform}
                      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                        isSel ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300' : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                      }`}
                    >
                      <span className={isSel ? 'text-primary-500' : 'text-neutral-400'}><Icon name={item.icon} /></span>
                      <span className="flex-1 text-sm font-medium truncate">{item.label}</span>
                      {item.hint && <span className="text-xs text-neutral-400 truncate max-w-[40%]">{item.hint}</span>}
                      {isSel && <kbd className="text-[10px] font-semibold text-neutral-400 bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded">↵</kbd>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-4 px-4 py-2.5 border-t border-neutral-100 dark:border-neutral-800 text-[11px] text-neutral-400">
          <span className="inline-flex items-center gap-1"><kbd className="bg-neutral-100 dark:bg-neutral-800 px-1 rounded">↑</kbd><kbd className="bg-neutral-100 dark:bg-neutral-800 px-1 rounded">↓</kbd> navigate</span>
          <span className="inline-flex items-center gap-1"><kbd className="bg-neutral-100 dark:bg-neutral-800 px-1 rounded">↵</kbd> select</span>
          <span className="ml-auto inline-flex items-center gap-1.5"><span className="w-4 h-4 rounded bg-gradient-to-br from-primary-400 to-primary-600 inline-block" /> Helix Command</span>
        </div>
      </div>
    </div>
  );
}
