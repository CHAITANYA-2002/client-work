import { Suspense, lazy, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getLeadCounts, type LeadCounts } from '../api/crm';
import LeadCaseList from '../components/leads/LeadCaseList';

const Trials = lazy(() => import('./Trials'));

type Source = 'trial' | 'signup' | 'lets_talk' | 'demo' | 'chat';

// Trigger master IDs from migrations 022/029/030 (production seed values).
const TRIGGER_MASTER_IDS = {
  signup_pending: 10,
  lets_talk: 12,
  demo_booked: 13,
} as const;

interface TabDef {
  id: Source;
  label: string;
  count?: number;
}

export default function Leads() {
  const [searchParams, setSearchParams] = useSearchParams();
  const source = (searchParams.get('source') as Source) || 'trial';
  const [counts, setCounts] = useState<LeadCounts>({ signup_pending: 0, lets_talk: 0, demo_booked: 0, total: 0 });

  const setSource = (s: Source) => {
    const p = new URLSearchParams(searchParams);
    if (s === 'trial') p.delete('source');
    else p.set('source', s);
    setSearchParams(p, { replace: true });
  };

  useEffect(() => {
    let active = true;
    getLeadCounts().then((c) => {
      if (active) setCounts(c);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [source]);

  const tabs: TabDef[] = [
    { id: 'trial', label: 'Trials' },
    { id: 'signup', label: 'Signups', count: counts.signup_pending },
    { id: 'lets_talk', label: "Let's Talk", count: counts.lets_talk },
    { id: 'demo', label: 'Demos', count: counts.demo_booked },
    { id: 'chat', label: 'Chat' },
  ];

  return (
    <div className="flex flex-col">
      {/* Tab bar */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const active = t.id === source;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSource(t.id)}
                className={`relative px-3 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap flex items-center gap-2 ${
                  active
                    ? 'border-primary-500 text-primary-700 dark:text-primary-300'
                    : 'border-transparent text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {t.label}
                {typeof t.count === 'number' && t.count > 0 && (
                  <span className={`inline-flex items-center justify-center px-1.5 min-w-[1.25rem] h-5 rounded-full text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                      : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-700 dark:text-neutral-200'
                  }`}>
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1">
        {source === 'trial' && (
          <Suspense fallback={<div className="p-4 text-sm text-neutral-500">Loading trials...</div>}>
            <Trials />
          </Suspense>
        )}
        {source === 'signup' && (
          <LeadCaseList triggerMasterId={TRIGGER_MASTER_IDS.signup_pending} source="signup" />
        )}
        {source === 'lets_talk' && (
          <LeadCaseList triggerMasterId={TRIGGER_MASTER_IDS.lets_talk} source="lets_talk" />
        )}
        {source === 'demo' && (
          <LeadCaseList triggerMasterId={TRIGGER_MASTER_IDS.demo_booked} source="demo" />
        )}
        {source === 'chat' && (
          <div className="p-8">
            <div className="card-light p-8 text-center max-w-xl mx-auto">
              <p className="text-sm text-neutral-700 dark:text-neutral-200 font-medium mb-1">Chat leads coming soon</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                SalesIQ chat visitors will appear here once the chat sync is configured. The sync currently runs but the message table is empty, so there are no chat-only leads to display yet.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
