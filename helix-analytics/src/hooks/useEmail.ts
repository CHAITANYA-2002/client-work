import { useState, useEffect, useCallback } from 'react';
import type { CrmEmail, CrmEmailMailbox, PaginationMeta } from '../types';
import {
  getMailboxes,
  getEmails,
  getEmailById,
  getEmailThread,
  getContactEmails,
  getUnreadCount,
  markEmailRead,
  type EmailListParams,
} from '../api/email';

// ─── useMailboxes ──────────────────────────────────────────────

export function useMailboxes() {
  const [data, setData] = useState<CrmEmailMailbox[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    try {
      setLoading(true);
      const result = await getMailboxes();
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch mailboxes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ─── useEmails ─────────────────────────────────────────────────

export function useEmails(params: Omit<EmailListParams, 'page' | 'pageSize'>) {
  const [data, setData] = useState<CrmEmail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1, page_size: 25, total_count: 0, total_pages: 0,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const fetch = useCallback(async () => {
    try {
      setLoading(true);
      const result = await getEmails({ ...params, page, pageSize });
      setData(result.data);
      setPagination(result.pagination);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch emails');
    } finally {
      setLoading(false);
    }
  }, [params.mailbox_id, params.folder, params.search, params.is_read,
      params.reply_status, params.assignment_filter,
      params.not_replied_days_min, params.not_replied_days_max,
      page, pageSize]);

  useEffect(() => { fetch(); }, [fetch]);

  const markReadInList = useCallback((emailId: number) => {
    setData(prev => prev.map(e => e.id === emailId ? { ...e, is_read: true } : e));
  }, []);

  return { data, loading, error, pagination, page, pageSize, setPage, setPageSize, refetch: fetch, markReadInList };
}

// ─── useEmailDetail ────────────────────────────────────────────

export function useEmailDetail(id: number | null) {
  const [data, setData] = useState<CrmEmail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    if (!id) { setData(null); return; }
    try {
      setLoading(true);
      const result = await getEmailById(id);
      setData(result);
      setError(null);
      // Auto-mark as read
      if (!result.is_read) {
        await markEmailRead(id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch email');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ─── useEmailThread ────────────────────────────────────────────

export function useEmailThread(threadId: string | null) {
  const [data, setData] = useState<CrmEmail[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    if (!threadId) { setData([]); return; }
    try {
      setLoading(true);
      const result = await getEmailThread(threadId);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch thread');
    } finally {
      setLoading(false);
    }
  }, [threadId]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, refetch: fetch };
}

// ─── useContactEmails ──────────────────────────────────────────

export function useContactEmails(contactId: number) {
  const [data, setData] = useState<CrmEmail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1, page_size: 25, total_count: 0, total_pages: 0,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const fetch = useCallback(async () => {
    try {
      setLoading(true);
      const result = await getContactEmails(contactId, page, pageSize);
      setData(result.data);
      setPagination(result.pagination);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch emails');
    } finally {
      setLoading(false);
    }
  }, [contactId, page, pageSize]);

  useEffect(() => { fetch(); }, [fetch]);

  return { data, loading, error, pagination, page, pageSize, setPage, setPageSize, refetch: fetch };
}

// ─── useUnreadCount ────────────────────────────────────────────

export function useUnreadCount(mailboxId?: number) {
  const [count, setCount] = useState(0);

  const fetch = useCallback(async () => {
    try {
      const result = await getUnreadCount(mailboxId);
      setCount(result);
    } catch {
      // silently fail for unread count
    }
  }, [mailboxId]);

  useEffect(() => { fetch(); }, [fetch]);
  // Refresh every 60 seconds
  useEffect(() => {
    const interval = setInterval(fetch, 60_000);
    return () => clearInterval(interval);
  }, [fetch]);

  return { count, refetch: fetch };
}
