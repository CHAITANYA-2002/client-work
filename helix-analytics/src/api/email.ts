import api from '../services/api';
import type { CrmEmail, CrmEmailMailbox, SendEmailInput, ActivityAttachment, PaginationMeta } from '../types';

// ─── Mailboxes ─────────────────────────────────────────────────

export async function getMailboxes(): Promise<CrmEmailMailbox[]> {
  const res = await api.get('/email/mailboxes');
  return res.data.data || [];
}

// ─── Email List ────────────────────────────────────────────────

export interface EmailListParams {
  mailbox_id?: number;
  folder?: string;
  search?: string;
  is_read?: boolean;
  reply_status?: 'not_replied';
  assignment_filter?: 'assigned' | 'unassigned';
  not_replied_days_min?: number;
  not_replied_days_max?: number;
  page: number;
  pageSize: number;
}

export async function getEmails(params: EmailListParams): Promise<{ data: CrmEmail[]; pagination: PaginationMeta }> {
  const sp = new URLSearchParams();
  if (params.mailbox_id) sp.set('mailbox_id', String(params.mailbox_id));
  if (params.folder) sp.set('folder', params.folder);
  if (params.search) sp.set('search', params.search);
  if (params.is_read !== undefined) sp.set('is_read', String(params.is_read));
  if (params.reply_status) sp.set('reply_status', params.reply_status);
  if (params.assignment_filter) sp.set('assignment_filter', params.assignment_filter);
  if (params.not_replied_days_min !== undefined) sp.set('not_replied_days_min', String(params.not_replied_days_min));
  if (params.not_replied_days_max !== undefined) sp.set('not_replied_days_max', String(params.not_replied_days_max));
  sp.set('page', String(params.page));
  sp.set('page_size', String(params.pageSize));

  const res = await api.get(`/email/messages?${sp.toString()}`);
  return {
    data: res.data.data || [],
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

// ─── Email Detail ──────────────────────────────────────────────

export async function getEmailById(id: number): Promise<CrmEmail> {
  const res = await api.get(`/email/messages/${id}`);
  return res.data.data;
}

// ─── Thread ────────────────────────────────────────────────────

export async function getEmailThread(threadId: string): Promise<CrmEmail[]> {
  const res = await api.get(`/email/threads/${encodeURIComponent(threadId)}`);
  return res.data.data || [];
}

// ─── Read/Unread ───────────────────────────────────────────────

export async function markEmailRead(id: number): Promise<void> {
  await api.post(`/email/messages/${id}/read`);
}

export async function markEmailUnread(id: number): Promise<void> {
  await api.post(`/email/messages/${id}/unread`);
}

// ─── Unread Count ──────────────────────────────────────────────

export async function getUnreadCount(mailboxId?: number): Promise<number> {
  const qs = mailboxId ? `?mailbox_id=${mailboxId}` : '';
  const res = await api.get(`/email/unread-count${qs}`);
  return res.data.data?.count || 0;
}

// ─── Send / Reply ──────────────────────────────────────────────

export async function sendEmail(input: SendEmailInput): Promise<CrmEmail> {
  const res = await api.post('/email/send', input);
  return res.data.data;
}

export async function replyToEmail(input: SendEmailInput): Promise<CrmEmail> {
  const res = await api.post('/email/reply', input);
  return res.data.data;
}

// ─── Upload ────────────────────────────────────────────────────

export async function uploadEmailAttachment(file: File): Promise<ActivityAttachment> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/email/uploads', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data;
}

// ─── Contact Emails ────────────────────────────────────────────

export async function getContactEmails(
  contactId: number,
  page: number,
  pageSize: number
): Promise<{ data: CrmEmail[]; pagination: PaginationMeta }> {
  const res = await api.get(`/crm/contacts/${contactId}/emails?page=${page}&page_size=${pageSize}`);
  return {
    data: res.data.data || [],
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

// ─── Link Email to Contact ──────────────────────────────────────

export async function linkEmailToContact(emailId: number, contactId: number): Promise<void> {
  await api.patch(`/email/messages/${emailId}/contact`, { contact_id: contactId });
}

// ─── Manual Sync ───────────────────────────────────────────────

export async function triggerMailboxSync(mailboxId: number): Promise<void> {
  await api.post(`/email/mailboxes/${mailboxId}/sync`);
}
