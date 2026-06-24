import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCasesList } from '../../api/crm';
import { getUsers } from '../../api/auth';
import type { CrmCase, CaseTriggerSeverity, User } from '../../types';

interface Props {
  triggerMasterId: number;
  source: 'signup' | 'lets_talk' | 'demo';
}

const SEVERITY_STYLES: Record<CaseTriggerSeverity, string> = {
  info: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  critical: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
};

const SOURCE_COPY: Record<Props['source'], { title: string; sub: string; empty: string }> = {
  signup: {
    title: 'Signups (no trial yet)',
    sub: 'People who registered on helixapi.com but have not started a trial. Reach out to help them activate.',
    empty: 'No pending signup leads. Nice work clearing the inbox.',
  },
  lets_talk: {
    title: "Let's Talk inquiries",
    sub: 'Contact-form submissions from helixapi.com. These are high-intent leads — call within an hour where possible.',
    empty: 'No open contact-form leads.',
  },
  demo: {
    title: 'Demo bookings',
    sub: 'People who scheduled a Helix demo via the booking widget. Confirm + prep before the meeting.',
    empty: 'No upcoming demos in the pipeline.',
  },
};

function formatRelativeTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function LeadCaseList({ triggerMasterId, source }: Props) {
  const [cases, setCases] = useState<CrmCase[]>([]);
  const [usersById, setUsersById] = useState<Record<number, User>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const copy = SOURCE_COPY[source];

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      getCasesList({ page: 1, pageSize: 100, triggerMasterId, status: 'open' }),
      getUsers(),
    ])
      .then(([res, users]) => {
        if (!active) return;
        setCases(res.data);
        setUsersById(Object.fromEntries(users.map((u) => [u.id, u])));
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load leads');
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [triggerMasterId]);

  return (
    <div className="p-4">
      <div className="mb-3">
        <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">{copy.title}</h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{copy.sub}</p>
      </div>

      {error && (
        <div className="card-light p-4 text-sm text-rose-600 dark:text-rose-400">
          Failed to load: {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 rounded-lg bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          ))}
        </div>
      ) : cases.length === 0 ? (
        <div className="card-light p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
          {copy.empty}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead className="bg-neutral-50 dark:bg-neutral-800/50">
              <tr>
                <th className="border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Contact</th>
                <th className="border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Email</th>
                <th className="border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Title</th>
                <th className="border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Severity</th>
                <th className="border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Opened</th>
                <th className="border border-neutral-200 dark:border-neutral-700 text-left px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Assigned</th>
                <th className="border border-neutral-200 dark:border-neutral-700 text-right px-2.5 py-1.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">Activities</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const sev = c.trigger_master_severity || 'info';
                const assignee = c.assigned_to ? usersById[c.assigned_to] : null;
                const url = `/customers/${c.contact_id}?tab=cases&case=${c.id}`;
                return (
                  <tr key={c.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors">
                    <td className="border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-2 text-xs">
                      <Link to={url} className="font-medium text-neutral-900 dark:text-neutral-100 hover:text-primary-600 dark:hover:text-primary-400">
                        {c.contact_name || c.contact_company || 'Unknown'}
                      </Link>
                    </td>
                    <td className="border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-2 text-xs text-neutral-600 dark:text-neutral-400">
                      {c.contact_email || '—'}
                    </td>
                    <td className="border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-2 text-xs text-neutral-700 dark:text-neutral-300 max-w-md truncate" title={c.trigger_title || undefined}>
                      {c.trigger_title || '—'}
                    </td>
                    <td className="border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-2 text-xs">
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${SEVERITY_STYLES[sev]}`}>
                        {sev}
                      </span>
                    </td>
                    <td className="border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-2 text-xs text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                      {formatRelativeTime(c.opened_at)}
                    </td>
                    <td className="border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-2 text-xs text-neutral-700 dark:text-neutral-300">
                      {assignee ? assignee.name : <span className="text-neutral-400 dark:text-neutral-500">unassigned</span>}
                    </td>
                    <td className="border border-neutral-150 dark:border-neutral-700/50 px-2.5 py-2 text-xs text-right tabular-nums text-neutral-600 dark:text-neutral-400">
                      {c.activity_count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
