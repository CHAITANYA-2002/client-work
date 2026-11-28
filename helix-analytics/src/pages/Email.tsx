import { Fragment, useState, useCallback, useMemo, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useMailboxes, useEmails, useEmailDetail, useEmailThread } from '../hooks/useEmail';
import { triggerMailboxSync, markEmailUnread } from '../api/email';
import EmailDetailView from '../components/email/EmailDetailView';
import EmailComposer from '../components/email/EmailComposer';
import NewEmailComposer from '../components/email/NewEmailComposer';
import LinkContactModal from '../components/email/LinkContactModal';
import CreateTaskModal from '../components/crm/CreateTaskModal';
import LogActivityModal from '../components/crm/LogActivityModal';
import type { CrmEmail, CrmEmailMailbox } from '../types';

// ─── Helpers ──────────────────────────────────────────────────────

function formatCompactTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();

  // Today → time only
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }

  // Yesterday
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }

  // Within this week (2-6 days ago)
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  }

  // Same year
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  // Older
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getCompactSenderName(email: CrmEmail): string {
  if (email.direction === 'inbound') {
    return email.from_name || email.from_address;
  }
  // Outbound: reply arrow signals direction, so just show recipient name
  const to = email.to_addresses[0];
  return to ? (to.name || to.address) : 'Unknown';
}

// ─── Match highlighting ──────────────────────────────────────────

function highlight(text: string | null | undefined, query: string): ReactNode {
  if (!text) return text ?? '';
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className="bg-primary-100 dark:bg-primary-900/40 text-primary-900 dark:text-primary-200 rounded px-0.5">
        {part}
      </mark>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

// ─── Debounce Hook ────────────────────────────────────────────────

function useDebounce(value: string, delay: number): string {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

// ─── Skeleton Components ──────────────────────────────────────────

function EmailListSkeleton() {
  return (
    <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="px-3 py-2 animate-pulse">
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-700 flex-shrink-0" />
            <div className="h-3 bg-neutral-200 dark:bg-neutral-700 rounded w-24 flex-shrink-0" />
            <div className="flex-1" />
            <div className="h-2.5 bg-neutral-100 dark:bg-neutral-800 rounded w-12" />
          </div>
          <div className="mt-1 pl-[14px]">
            <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmailDetailSkeleton() {
  return (
    <div className="p-6 space-y-5 animate-pulse">
      <div className="h-5 bg-neutral-200 dark:bg-neutral-700 rounded w-2/3" />
      <div className="flex items-start gap-3 py-4 border-t border-neutral-100 dark:border-neutral-800">
        <div className="w-10 h-10 rounded-full bg-neutral-200 dark:bg-neutral-700" />
        <div className="space-y-2 flex-1">
          <div className="h-3.5 bg-neutral-200 dark:bg-neutral-700 rounded w-32" />
          <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded w-48" />
        </div>
      </div>
      <div className="space-y-2 pt-4">
        <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded w-full" />
        <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded w-full" />
        <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded w-5/6" />
        <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded w-4/6" />
        <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded w-3/4" />
      </div>
    </div>
  );
}

// ─── Email List Item ──────────────────────────────────────────────

interface EmailListItemProps {
  email: CrmEmail;
  isSelected: boolean;
  isEven: boolean;
  onClick: () => void;
  onLinkContact?: (email: CrmEmail) => void;
  searchQuery?: string;
}

function EmailListItem({ email, isSelected, isEven, onClick, onLinkContact, searchQuery = '' }: EmailListItemProps) {
  const isUnread = !email.is_read;
  const isOutbound = email.direction === 'outbound';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left px-3 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-400 ${
        isSelected
          ? 'bg-primary-50 dark:bg-primary-900/20'
          : isUnread
          ? `${isEven ? 'bg-neutral-50/50 dark:bg-neutral-800/30' : 'bg-white dark:bg-neutral-900'} hover:bg-neutral-100/70 dark:hover:bg-neutral-800/70`
          : `${isEven ? 'bg-neutral-50/50 dark:bg-neutral-800/30' : ''} hover:bg-neutral-100/70 dark:hover:bg-neutral-800/50`
      }`}
    >
      {/* Row 1: Dot + Reply Arrow + Sender (count) ... icons ... Timestamp */}
      <div className="flex items-center gap-1.5">
        {/* Unread dot */}
        <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isUnread ? 'bg-primary-500' : 'invisible'}`} aria-hidden="true" />

        {/* Reply arrow — outbound means we replied last */}
        {isOutbound && (
          <svg className="w-3.5 h-3.5 flex-shrink-0 text-neutral-400 dark:text-neutral-500" aria-hidden="true" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
          </svg>
        )}

        {/* Sender name */}
        <span className={`text-[13px] truncate max-w-[140px] flex-shrink-0 ${
          isUnread ? 'font-semibold text-neutral-900 dark:text-neutral-100' : 'text-neutral-700 dark:text-neutral-300'
        }`}>
          {highlight(getCompactSenderName(email), searchQuery)}
        </span>

        {/* Thread count */}
        {(email.thread_count ?? 0) > 1 && (
          <span className="flex-shrink-0 text-[11px] font-medium text-neutral-400 dark:text-neutral-500 tabular-nums">
            {email.thread_count}
          </span>
        )}

        {/* Spacer */}
        <div className="flex-1 min-w-0" />

        {/* Attachment icon */}
        {!!email.has_attachments && (
          <svg className="w-3.5 h-3.5 flex-shrink-0 text-neutral-400 dark:text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
        )}

        {/* Contact link icon */}
        {email.contact_id ? (
          <Link
            to={`/customers/${email.contact_id}`}
            onClick={(e) => e.stopPropagation()}
            className="flex-shrink-0 p-0.5 rounded text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors"
            title={email.contact_name || 'View customer'}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </Link>
        ) : onLinkContact ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onLinkContact(email); }}
            className="flex-shrink-0 p-0.5 rounded text-neutral-300 dark:text-neutral-600 hover:text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/30 transition-colors"
            title="Link to customer"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
          </button>
        ) : null}

        {/* Timestamp */}
        <span className={`text-[11px] flex-shrink-0 tabular-nums ${
          isUnread ? 'font-semibold text-primary-600 dark:text-primary-400' : 'text-neutral-400 dark:text-neutral-500'
        }`}>
          {formatCompactTime(email.received_at)}
        </span>
      </div>

      {/* Row 2: Subject — snippet */}
      <div className="mt-0.5 pl-[14px]">
        <p className={`text-[13px] truncate ${isUnread ? 'font-medium' : ''}`}>
          <span className={isUnread ? 'text-neutral-800 dark:text-neutral-200' : 'text-neutral-600 dark:text-neutral-400'}>
            {highlight(email.subject || '(No subject)', searchQuery)}
          </span>
          {email.snippet && (
            <span className="text-neutral-400 dark:text-neutral-500 font-normal">
              {' — '}{highlight(email.snippet, searchQuery)}
            </span>
          )}
        </p>
      </div>
    </button>
  );
}

// ─── Email Page ───────────────────────────────────────────────────

const LEFT_PANEL_WIDTH_KEY = 'email.leftPanelWidth';
const LEFT_PANEL_MIN_W = 320;
const LEFT_PANEL_MAX_W = 640;
const LEFT_PANEL_DEFAULT_W = 420;

export default function EmailPage() {
  const { emailId: urlEmailId } = useParams<{ emailId?: string }>();
  const navigate = useNavigate();

  // Left panel width (resizable, persisted)
  const [leftWidth, setLeftWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return LEFT_PANEL_DEFAULT_W;
    const saved = window.localStorage.getItem(LEFT_PANEL_WIDTH_KEY);
    const n = saved ? parseInt(saved, 10) : NaN;
    return Number.isFinite(n) && n >= LEFT_PANEL_MIN_W && n <= LEFT_PANEL_MAX_W ? n : LEFT_PANEL_DEFAULT_W;
  });
  useEffect(() => {
    window.localStorage.setItem(LEFT_PANEL_WIDTH_KEY, String(leftWidth));
  }, [leftWidth]);
  const startLeftPanelDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = leftWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(LEFT_PANEL_MAX_W, Math.max(LEFT_PANEL_MIN_W, startW + (ev.clientX - startX)));
      setLeftWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [leftWidth]);

  // Filters
  const [selectedMailboxId, setSelectedMailboxId] = useState<number | undefined>(undefined);
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const [readFilter, setReadFilter] = useState<boolean | undefined>(undefined);
  const [folderFilter, setFolderFilter] = useState<string | undefined>('INBOX');

  // Follow-up / reply status filter
  const [replyFilter, setReplyFilter] = useState<'not_replied' | 'assigned_not_replied' | 'unassigned_not_replied' | null>(null);
  const [dayRange, setDayRange] = useState<'0-3' | '4-7' | '8-30' | null>(null);

  // Selection & composing — initialize from URL param if present
  const [selectedEmailId, setSelectedEmailId] = useState<number | null>(
    urlEmailId ? Number(urlEmailId) : null
  );
  const [showComposer, setShowComposer] = useState(false);
  const [showNewCompose, setShowNewCompose] = useState(false);
  const [isReplyAll, setIsReplyAll] = useState(false);
  const [replyTargetEmail, setReplyTargetEmail] = useState<CrmEmail | null>(null);

  // Contact linking
  const [linkingEmail, setLinkingEmail] = useState<CrmEmail | null>(null);

  // Task / Activity modals from email
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [showLogActivity, setShowLogActivity] = useState(false);

  // Sync
  const [syncing, setSyncing] = useState(false);

  // Collapsible header
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  // Refs
  const listContainerRef = useRef<HTMLDivElement>(null);
  const hasInitializedRef = useRef(false);

  // Data
  const { data: mailboxes, loading: mailboxesLoading } = useMailboxes();
  const activeMailboxId = selectedMailboxId || (mailboxes.length > 0 ? mailboxes[0].id : undefined);

  const emailsParams = useMemo(() => {
    const base: Record<string, unknown> = {
      mailbox_id: activeMailboxId,
      folder: folderFilter,
      search: debouncedSearch || undefined,
      is_read: readFilter,
    };

    // Apply follow-up / reply status filters
    if (replyFilter) {
      base.reply_status = 'not_replied';
      if (replyFilter === 'assigned_not_replied') {
        base.assignment_filter = 'assigned';
      } else if (replyFilter === 'unassigned_not_replied') {
        base.assignment_filter = 'unassigned';
      }
    }

    // Apply day-range filter (only when a reply filter is active)
    if (replyFilter && dayRange) {
      const [min, max] = dayRange.split('-').map(Number);
      base.not_replied_days_min = min;
      base.not_replied_days_max = max;
    }

    return base;
  }, [activeMailboxId, folderFilter, debouncedSearch, readFilter, replyFilter, dayRange]);

  const {
    data: emails,
    loading: emailsLoading,
    pagination,
    page,
    setPage,
    refetch: refetchEmails,
    markReadInList,
  } = useEmails(emailsParams);

  const { data: selectedEmail, loading: detailLoading } = useEmailDetail(selectedEmailId);

  // Load full thread when we have a selected email
  const threadId = selectedEmail?.thread_id || null;
  const { data: threadEmails, loading: threadLoading, refetch: refetchThread } = useEmailThread(threadId);

  // The last email in the thread is the one we reply to (for proper In-Reply-To headers)
  const latestThreadEmail = threadEmails.length > 0 ? threadEmails[threadEmails.length - 1] : selectedEmail;

  // Auto-select first mailbox
  useEffect(() => {
    if (!selectedMailboxId && mailboxes.length > 0) {
      setSelectedMailboxId(mailboxes[0].id);
    }
  }, [mailboxes, selectedMailboxId]);

  // Reset selection when filters change (skip initial mailbox load to preserve URL-based selection)
  useEffect(() => {
    if (!hasInitializedRef.current) {
      if (activeMailboxId) {
        hasInitializedRef.current = true;
      }
      return;
    }
    handleDeselectEmail();
  }, [activeMailboxId, folderFilter, debouncedSearch, readFilter, replyFilter, dayRange]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handlers
  const handleSelectEmail = useCallback((email: CrmEmail) => {
    setSelectedEmailId(email.id);
    setShowComposer(false);
    setShowNewCompose(false);
    if (!email.is_read) markReadInList(email.id);
    navigate(`/email/${email.id}`, { replace: true });
  }, [navigate, markReadInList]);

  const handleDeselectEmail = useCallback(() => {
    setSelectedEmailId(null);
    setShowComposer(false);
    navigate('/email', { replace: true });
  }, [navigate]);

  const handleSync = useCallback(async () => {
    if (!activeMailboxId) return;
    setSyncing(true);
    try {
      await triggerMailboxSync(activeMailboxId);
      // Wait briefly for sync to process, then refresh
      setTimeout(() => {
        refetchEmails();
        setSyncing(false);
      }, 2000);
    } catch {
      setSyncing(false);
    }
  }, [activeMailboxId, refetchEmails]);

  const handleReplySent = useCallback(() => {
    setShowComposer(false);
    // Refresh thread to show the new reply inline
    refetchThread();
    // Also refresh email list for updated timestamps/read status
    refetchEmails();
  }, [refetchThread, refetchEmails]);

  const handleToggleRead = useCallback(async () => {
    if (!selectedEmail) return;
    try {
      if (selectedEmail.is_read) {
        await markEmailUnread(selectedEmail.id);
      }
      refetchEmails();
    } catch {
      // ignore
    }
  }, [selectedEmail, refetchEmails]);

  // Current mailbox
  const currentMailbox: CrmEmailMailbox | undefined = mailboxes.find((m) => m.id === activeMailboxId);

  // Folder pills
  const folders = useMemo(() => {
    if (!currentMailbox) return [];
    return currentMailbox.folders_to_sync || ['INBOX', 'SENT'];
  }, [currentMailbox]);

  return (
    <div className="flex h-[calc(100vh-64px)]">
      {/* ─── Left Panel: Email List ──────────────────────────── */}
      <div
        style={{ width: leftWidth }}
        className="flex-shrink-0 max-w-full border-r border-neutral-200 dark:border-neutral-800 flex flex-col bg-white dark:bg-neutral-900"
      >
        {/* Header Controls — collapsible */}
        <div className="border-b border-neutral-100 dark:border-neutral-800">
          {/* Always-visible compact bar */}
          <div className="px-3 py-2 flex items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 min-w-0">
              <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
                placeholder="Search emails..."
                className="w-full h-8 pl-8 pr-3 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-sm text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-shadow"
                aria-label="Search emails"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => { setSearchInput(''); setPage(1); }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                  aria-label="Clear search"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            {/* Active filter count badge */}
            {(folderFilter || readFilter === false || replyFilter) && (
              <span className="flex-shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-[10px] font-semibold text-primary-700 dark:text-primary-300 tabular-nums">
                {[folderFilter, readFilter === false, replyFilter].filter(Boolean).length}
              </span>
            )}

            {/* Compose button */}
            <button
              type="button"
              onClick={() => { setShowNewCompose(true); setSelectedEmailId(null); setShowComposer(false); }}
              className="h-8 w-8 flex-shrink-0 flex items-center justify-center rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
              title="Compose"
              aria-label="Compose"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>

            {/* Sync button */}
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing || !activeMailboxId}
              className="h-8 w-8 flex-shrink-0 flex items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
              title="Sync mailbox"
              aria-label="Sync mailbox"
            >
              <svg className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>

            {/* Expand/collapse toggle */}
            <button
              type="button"
              onClick={() => setFiltersExpanded(!filtersExpanded)}
              className="h-8 w-8 flex-shrink-0 flex items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              title={filtersExpanded ? 'Hide filters' : 'Show filters'}
              aria-label={filtersExpanded ? 'Hide filters' : 'Show filters'}
            >
              <svg className={`w-4 h-4 transition-transform duration-200 ${filtersExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          </div>

          {/* Expanded filter controls */}
          {filtersExpanded && (
            <div className="px-3 pb-3 space-y-2.5">
              {/* Mailbox Selector */}
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  {mailboxesLoading ? (
                    <div className="h-8 bg-neutral-100 dark:bg-neutral-800 rounded-lg animate-pulse" />
                  ) : (
                    <select
                      value={activeMailboxId || ''}
                      onChange={(e) => {
                        setSelectedMailboxId(e.target.value ? Number(e.target.value) : undefined);
                        setPage(1);
                      }}
                      className="w-full h-8 px-3 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-shadow appearance-none cursor-pointer"
                      aria-label="Select mailbox"
                    >
                      {mailboxes.map((mb) => (
                        <option key={mb.id} value={mb.id}>
                          {mb.display_name} ({mb.email_address})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Folder Pills + Read Filter */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => { setFolderFilter(undefined); setPage(1); }}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    !folderFilter
                      ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  All
                </button>
                {folders.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => { setFolderFilter(f); setPage(1); }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors capitalize ${
                      folderFilter === f
                        ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                  >
                    {f.toLowerCase()}
                  </button>
                ))}

                <div className="w-px h-4 bg-neutral-200 dark:bg-neutral-700 mx-0.5" />

                <button
                  type="button"
                  onClick={() => {
                    setReadFilter(readFilter === false ? undefined : false);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    readFilter === false
                      ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  Unread
                </button>
              </div>

              {/* Follow-up Filter */}
              <div className="flex items-center gap-1.5">
                <select
                  value={replyFilter || ''}
                  onChange={(e) => {
                    const v = e.target.value as typeof replyFilter;
                    setReplyFilter(v || null);
                    setDayRange(null);
                    setPage(1);
                  }}
                  className={`h-7 px-2 pr-6 rounded-md text-xs font-medium border-0 appearance-none cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-primary-400 ${
                    replyFilter
                      ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                  style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 4px center' }}
                >
                  <option value="">All threads</option>
                  <option value="not_replied">Not replied</option>
                  <option value="assigned_not_replied">Assigned · No reply</option>
                  <option value="unassigned_not_replied">Unassigned · No reply</option>
                </select>

                {replyFilter && (
                  <>
                    {([
                      { key: '0-3' as const, label: '0-3d' },
                      { key: '4-7' as const, label: '4-7d' },
                      { key: '8-30' as const, label: '8-30d' },
                    ] as const).map(({ key, label }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => { setDayRange(dayRange === key ? null : key); setPage(1); }}
                        className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
                          dayRange === key
                            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Email List */}
        <div ref={listContainerRef} className="flex-1 overflow-y-auto">
          {emailsLoading ? (
            <EmailListSkeleton />
          ) : emails.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-16 px-6 text-center">
              <div className="w-16 h-16 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-neutral-300 dark:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <p className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
                No emails found
              </p>
              <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
                {debouncedSearch ? 'Try a different search term' : 'This mailbox is empty'}
              </p>
            </div>
          ) : (
            emails.map((email, idx) => (
              <EmailListItem
                key={email.id}
                email={email}
                isSelected={selectedEmailId === email.id}
                isEven={idx % 2 === 0}
                onClick={() => handleSelectEmail(email)}
                onLinkContact={setLinkingEmail}
                searchQuery={debouncedSearch}
              />
            ))
          )}
        </div>

        {/* Pagination */}
        {pagination.total_pages > 1 && (
          <div className="border-t border-neutral-100 dark:border-neutral-800 px-4 py-2.5 flex items-center justify-between">
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              {((page - 1) * pagination.page_size + 1).toLocaleString()}&ndash;{Math.min(page * pagination.page_size, pagination.total_count).toLocaleString()} of {pagination.total_count.toLocaleString()}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage(page - 1)}
                disabled={page <= 1}
                className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                aria-label="Previous page"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <span className="text-xs text-neutral-600 dark:text-neutral-400 tabular-nums px-1.5">
                {page} / {pagination.total_pages}
              </span>
              <button
                type="button"
                onClick={() => setPage(page + 1)}
                disabled={page >= pagination.total_pages}
                className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                aria-label="Next page"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── Drag handle between panels ──────────────────────── */}
      <div
        onMouseDown={startLeftPanelDrag}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize email list"
        className="w-1 cursor-col-resize bg-transparent hover:bg-primary-400/40 active:bg-primary-500/60 transition-colors flex-shrink-0"
      />

      {/* ─── Right Panel: Detail / Empty State ───────────────── */}
      <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-neutral-900">
        {showNewCompose ? (
          <NewEmailComposer
            mailboxes={mailboxes}
            defaultMailboxId={activeMailboxId}
            onSent={() => { setShowNewCompose(false); refetchEmails(); }}
            onCancel={() => setShowNewCompose(false)}
          />
        ) : selectedEmailId === null ? (
          /* Empty state */
          <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
            <div className="w-20 h-20 rounded-2xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-5">
              <svg className="w-10 h-10 text-neutral-300 dark:text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-neutral-600 dark:text-neutral-400">
              Select an email to read
            </h3>
            <p className="text-sm text-neutral-400 dark:text-neutral-500 mt-1.5 max-w-xs">
              Choose a conversation from the list to view its contents and reply.
            </p>
          </div>
        ) : detailLoading || (threadLoading && threadEmails.length === 0) ? (
          <EmailDetailSkeleton />
        ) : selectedEmail ? (
          <div className="flex flex-col h-full">
            {/* Toolbar */}
            <div className="px-6 py-2 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-2">
              {/* Back button (mobile-friendly) */}
              <button
                type="button"
                onClick={handleDeselectEmail}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors lg:hidden"
                aria-label="Back to list"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div className="flex-1" />

              {/* Mark unread */}
              {!!selectedEmail.is_read && (
                <div className="relative group">
                  <button
                    type="button"
                    onClick={handleToggleRead}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                    aria-label="Mark as unread"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </button>
                  <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-[60] px-2 py-1 text-[11px] font-medium text-white bg-neutral-800 dark:bg-neutral-200 dark:text-neutral-800 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-75 pointer-events-none">Mark as unread</span>
                </div>
              )}

              {/* Reply */}
              <div className="relative group">
                <button
                  type="button"
                  onClick={() => { setIsReplyAll(false); setReplyTargetEmail(null); setShowComposer(!showComposer || isReplyAll); }}
                  className={`p-1.5 rounded-lg transition-colors ${
                    showComposer && !isReplyAll
                      ? 'text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30'
                      : 'text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                  aria-label="Reply"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                  </svg>
                </button>
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-[60] px-2 py-1 text-[11px] font-medium text-white bg-neutral-800 dark:bg-neutral-200 dark:text-neutral-800 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-75 pointer-events-none">Reply</span>
              </div>

              {/* Reply All */}
              <div className="relative group">
                <button
                  type="button"
                  onClick={() => { setIsReplyAll(true); setReplyTargetEmail(null); setShowComposer(!showComposer || !isReplyAll); }}
                  className={`p-1.5 rounded-lg transition-colors ${
                    showComposer && isReplyAll
                      ? 'text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30'
                      : 'text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                  aria-label="Reply All"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 10h10a8 8 0 018 8v2M7 10l6 6m-6-6l6-6" opacity={0.4} />
                  </svg>
                </button>
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-[60] px-2 py-1 text-[11px] font-medium text-white bg-neutral-800 dark:bg-neutral-200 dark:text-neutral-800 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-75 pointer-events-none">Reply All</span>
              </div>

              {/* Separator */}
              {!!selectedEmail.contact_id && (
                <div className="w-px h-4 bg-neutral-200 dark:bg-neutral-700" />
              )}

              {/* Create Task — only when linked to a contact */}
              {!!selectedEmail.contact_id && (
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => setShowCreateTask(true)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                    aria-label="Create Task"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                  </button>
                  <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-[60] px-2 py-1 text-[11px] font-medium text-white bg-neutral-800 dark:bg-neutral-200 dark:text-neutral-800 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-75 pointer-events-none">Create Task</span>
                </div>
              )}

              {/* Log Activity — only when linked to a contact */}
              {!!selectedEmail.contact_id && (
                <div className="relative group">
                  <button
                    type="button"
                    onClick={() => setShowLogActivity(true)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                    aria-label="Log Activity"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                  <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-[60] px-2 py-1 text-[11px] font-medium text-white bg-neutral-800 dark:bg-neutral-200 dark:text-neutral-800 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-75 pointer-events-none">Log Activity</span>
                </div>
              )}
            </div>

            {/* Email Content + Composer */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto">
                <EmailDetailView
                  email={selectedEmail}
                  threadEmails={threadEmails}
                  onReply={(email?: CrmEmail) => { setIsReplyAll(false); setReplyTargetEmail(email || null); setShowComposer(true); }}
                  onReplyAll={(email?: CrmEmail) => { setIsReplyAll(true); setReplyTargetEmail(email || null); setShowComposer(true); }}
                />
              </div>

              {/* Reply Composer */}
              {showComposer && activeMailboxId && (replyTargetEmail || latestThreadEmail) && (
                <EmailComposer
                  originalEmail={(replyTargetEmail || latestThreadEmail)!}
                  mailboxId={activeMailboxId}
                  mailboxEmail={currentMailbox?.email_address}
                  replyAll={isReplyAll}
                  onSent={handleReplySent}
                  onCancel={() => setShowComposer(false)}
                />
              )}
            </div>
          </div>
        ) : (
          /* Error / not found */
          <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
            <div className="w-16 h-16 rounded-full bg-rose-50 dark:bg-rose-900/20 flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
              Email not found
            </p>
            <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
              This email may have been deleted or moved.
            </p>
          </div>
        )}
      </div>

      {/* Link Contact Modal */}
      {linkingEmail && (
        <LinkContactModal
          email={linkingEmail}
          onClose={() => setLinkingEmail(null)}
          onLinked={() => { setLinkingEmail(null); refetchEmails(); }}
        />
      )}

      {/* Create Task Modal */}
      {selectedEmail?.contact_id && (
        <CreateTaskModal
          open={showCreateTask}
          contactId={selectedEmail.contact_id}
          onClose={() => setShowCreateTask(false)}
          onCreated={() => setShowCreateTask(false)}
          initialTitle={`Follow up: ${selectedEmail.subject || '(No subject)'}`}
          initialDescription={`Re: email thread "${selectedEmail.subject || ''}" — ${selectedEmail.from_name || selectedEmail.from_address}`}
          initialType="follow_up"
        />
      )}

      {/* Log Activity Modal */}
      {selectedEmail?.contact_id && (
        <LogActivityModal
          open={showLogActivity}
          contactId={selectedEmail.contact_id}
          onClose={() => setShowLogActivity(false)}
          onCreated={() => setShowLogActivity(false)}
          initialSubject={`Email: ${selectedEmail.subject || '(No subject)'}`}
          initialDescription={`Thread with ${selectedEmail.from_name || selectedEmail.from_address} — ${threadEmails.length || 1} email(s)`}
          initialType="email"
        />
      )}
    </div>
  );
}
