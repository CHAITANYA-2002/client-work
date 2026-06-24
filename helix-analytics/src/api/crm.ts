import api from '../services/api';
import type {
  PaginationMeta,
  UnifiedContact,
  ContactDetail,
  ContactSubscription,
  ContactInvoice,
  CrmActivity,
  CrmTask,
  CrmCaseTrigger,
  CrmCase,
  CaseStatus,
  CaseTriggerMaster,
  DailyOpsStats,
  CustomerChat,
  CreateLeadInput,
  UpdateContactInput,
  CreateActivityInput,
  UpdateActivityInput,
  ActivityAttachment,
  CreateTaskInput,
  UpdateTaskInput,
  CreateCaseInput,
  UpdateCaseInput,
  CrmTaskStatus,
  ActivityType,
  CaseJourneyStep,
  CompleteJourneyStepInput,
  EngagementScoreLogEntry,
  CaseResolution,
} from '../types';

// ========== Contacts List ==========

interface ContactsListParams {
  page: number;
  pageSize: number;
  search: string;
  sortBy: string;
  sortDirection: 'asc' | 'desc';
  contactStatus?: string;
  source?: string;
  currency?: string;
  hasSignals?: boolean;
}

interface ContactsListResponse {
  data: UnifiedContact[];
  stats: Record<string, number>;
  pagination: PaginationMeta;
}

export async function getContactsList(params: ContactsListParams): Promise<ContactsListResponse> {
  const sp = new URLSearchParams();
  sp.set('page', String(params.page));
  sp.set('page_size', String(params.pageSize));
  if (params.search) sp.set('search', params.search);
  sp.set('sort_by', params.sortBy);
  sp.set('sort_direction', params.sortDirection);
  if (params.contactStatus && params.contactStatus !== 'all') sp.set('contact_status', params.contactStatus);
  if (params.source && params.source !== 'all') sp.set('source', params.source);
  if (params.currency) sp.set('currency', params.currency);
  if (params.hasSignals) sp.set('has_signals', 'true');

  const res = await api.get(`/crm/contacts?${sp.toString()}`);
  return {
    data: res.data.data || [],
    stats: res.data.stats || {},
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

// ========== Contact Search (autocomplete) ==========

export interface SearchContactResult {
  id: number;
  name: string | null;
  email: string | null;
  company: string | null;
  contact_status: string;
}

export async function searchContacts(q: string): Promise<SearchContactResult[]> {
  if (!q.trim()) return [];
  const res = await api.get(`/crm/contacts/search?q=${encodeURIComponent(q.trim())}&limit=8`);
  return res.data.data || [];
}

// ========== Contact Detail ==========

export async function getContactDetail(contactId: number): Promise<ContactDetail> {
  const res = await api.get(`/crm/contacts/${contactId}`);
  return res.data.data;
}

// ========== Create Lead ==========

export async function createLead(input: CreateLeadInput): Promise<ContactDetail> {
  const res = await api.post('/crm/contacts', input);
  return res.data.data;
}

// ========== Update Contact ==========

export async function updateContact(contactId: number, input: UpdateContactInput): Promise<ContactDetail> {
  const res = await api.patch(`/crm/contacts/${contactId}`, input);
  return res.data.data;
}

// ========== Contact Subscriptions ==========

export async function getContactSubscriptions(contactId: number): Promise<ContactSubscription[]> {
  const res = await api.get(`/crm/contacts/${contactId}/subscriptions`);
  return res.data.data || [];
}

// ========== Contact Invoices ==========

interface PaginatedInvoicesResponse {
  data: ContactInvoice[];
  pagination: PaginationMeta;
}

export async function getContactInvoices(contactId: number, page: number, pageSize: number): Promise<PaginatedInvoicesResponse> {
  const res = await api.get(`/crm/contacts/${contactId}/invoices?page=${page}&page_size=${pageSize}`);
  return {
    data: res.data.data || [],
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

// ========== Activities ==========

interface PaginatedActivitiesResponse {
  data: CrmActivity[];
  pagination: PaginationMeta;
}

// ========== Global Activities List ==========

interface ActivitiesListParams {
  page: number;
  pageSize: number;
  search?: string;
  sortBy?: string;
  sortDirection?: string;
  activityType?: ActivityType;
  dateFrom?: string;
  dateTo?: string;
}

export async function getActivitiesList(params: ActivitiesListParams): Promise<PaginatedActivitiesResponse> {
  const sp = new URLSearchParams();
  sp.set('page', String(params.page));
  sp.set('page_size', String(params.pageSize));
  if (params.search) sp.set('search', params.search);
  if (params.sortBy) sp.set('sort_by', params.sortBy);
  if (params.sortDirection) sp.set('sort_direction', params.sortDirection);
  if (params.activityType) sp.set('type', params.activityType);
  if (params.dateFrom) sp.set('date_from', params.dateFrom);
  if (params.dateTo) sp.set('date_to', params.dateTo);

  const res = await api.get(`/crm/activities?${sp.toString()}`);
  return {
    data: res.data.data || [],
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

export async function getContactActivities(contactId: number, page: number, pageSize: number): Promise<PaginatedActivitiesResponse> {
  const res = await api.get(`/crm/contacts/${contactId}/activities?page=${page}&page_size=${pageSize}`);
  return {
    data: res.data.data || [],
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

export async function createContactActivity(contactId: number, input: CreateActivityInput): Promise<CrmActivity> {
  const res = await api.post(`/crm/contacts/${contactId}/activities`, input);
  return res.data.data;
}

export async function deleteContactActivity(activityId: number): Promise<void> {
  await api.delete(`/crm/activities/${activityId}`);
}

export async function updateContactActivity(activityId: number, input: UpdateActivityInput): Promise<CrmActivity> {
  const res = await api.patch(`/crm/activities/${activityId}`, input);
  return res.data.data;
}

export async function uploadFile(file: File): Promise<ActivityAttachment> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/crm/uploads', formData, {
    headers: { 'Content-Type': undefined },
  });
  return res.data.data;
}

// ========== Tasks ==========

export async function getContactTasks(contactId: number, statusFilter?: CrmTaskStatus): Promise<CrmTask[]> {
  const sp = new URLSearchParams();
  if (statusFilter) sp.set('status', statusFilter);
  const qs = sp.toString();
  const res = await api.get(`/crm/contacts/${contactId}/tasks${qs ? `?${qs}` : ''}`);
  return res.data.data || [];
}

export async function createContactTask(contactId: number, input: CreateTaskInput): Promise<CrmTask> {
  const res = await api.post(`/crm/contacts/${contactId}/tasks`, input);
  return res.data.data;
}

export async function updateContactTask(taskId: number, input: UpdateTaskInput): Promise<CrmTask> {
  const res = await api.patch(`/crm/tasks/${taskId}`, input);
  return res.data.data;
}

export async function deleteContactTask(taskId: number): Promise<void> {
  await api.delete(`/crm/tasks/${taskId}`);
}

// ========== Contact Chats (SalesIQ) ==========

interface PaginatedChatsResponse {
  data: CustomerChat[];
  pagination: PaginationMeta;
}

export async function getContactChats(contactId: number, page: number, pageSize: number): Promise<PaginatedChatsResponse> {
  const res = await api.get(`/crm/contacts/${contactId}/chats?page=${page}&page_size=${pageSize}`);
  return {
    data: res.data.data || [],
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

// ========== Case Triggers ==========

export async function getContactTriggers(contactId: number, includeResolved?: boolean): Promise<CrmCaseTrigger[]> {
  const qs = includeResolved ? '?include_resolved=true' : '';
  const res = await api.get(`/crm/contacts/${contactId}/triggers${qs}`);
  return res.data.data || [];
}

export async function resolveCaseTrigger(triggerId: number): Promise<void> {
  await api.post(`/crm/triggers/${triggerId}/resolve`);
}

// ========== Manual Trigger Detection ==========

export async function triggerDetection(): Promise<{ detected: number; resolved: number; cases_opened: number }> {
  const res = await api.post('/crm/triggers/detect');
  return res.data.data;
}

// ========== Trigger Masters ==========

export async function getTriggerMasters(): Promise<CaseTriggerMaster[]> {
  const res = await api.get('/crm/trigger-masters');
  return res.data.data || [];
}

export async function createTriggerMaster(input: { name: string; slug: string; severity: string; resolutions?: string[] }): Promise<CaseTriggerMaster> {
  const res = await api.post('/crm/trigger-masters', input);
  return res.data.data;
}

export async function updateTriggerMaster(id: number, input: { name?: string; severity?: string; resolutions?: string[] }): Promise<CaseTriggerMaster> {
  const res = await api.patch(`/crm/trigger-masters/${id}`, input);
  return res.data.data;
}

export async function deleteTriggerMaster(id: number): Promise<void> {
  await api.delete(`/crm/trigger-masters/${id}`);
}

// ========== Cases ==========

export interface CasesListParams {
  page: number;
  pageSize: number;
  triggerMasterId?: number;
  status?: CaseStatus;
  assignedTo?: number | string;
  search?: string;
  sortBy?: string;
  sortDirection?: string;
  sadPathOnly?: boolean;
  excludeFlagged?: boolean;
  currency?: string;
}

interface CasesListResponse {
  data: CrmCase[];
  pagination: PaginationMeta;
}

export async function getCasesList(params: CasesListParams): Promise<CasesListResponse> {
  const sp = new URLSearchParams();
  sp.set('page', String(params.page));
  sp.set('page_size', String(params.pageSize));
  if (params.triggerMasterId) sp.set('trigger_master_id', String(params.triggerMasterId));
  if (params.status) sp.set('status', params.status);
  if (params.assignedTo) sp.set('assigned_to', String(params.assignedTo));
  if (params.search) sp.set('search', params.search);
  if (params.sortBy) sp.set('sort_by', params.sortBy);
  if (params.sortDirection) sp.set('sort_direction', params.sortDirection);
  if (params.sadPathOnly) sp.set('sad_path', 'true');
  else if (params.excludeFlagged) sp.set('sad_path', 'exclude');
  if (params.currency) sp.set('currency', params.currency);

  const res = await api.get(`/crm/cases?${sp.toString()}`);
  return {
    data: res.data.data || [],
    pagination: res.data.pagination || { page: 1, page_size: 25, total_count: 0, total_pages: 0 },
  };
}

export async function getDailyOpsStats(currency?: string): Promise<DailyOpsStats> {
  const sp = new URLSearchParams();
  if (currency) sp.set('currency', currency);
  const url = sp.toString() ? `/crm/cases/stats?${sp.toString()}` : '/crm/cases/stats';
  const res = await api.get(url);
  return res.data.data;
}

export interface LeadCounts {
  signup_pending: number;
  lets_talk: number;
  demo_booked: number;
  total: number;
}

export async function getLeadCounts(): Promise<LeadCounts> {
  const res = await api.get('/crm/cases/lead-counts');
  return res.data.data || { signup_pending: 0, lets_talk: 0, demo_booked: 0, total: 0 };
}

export async function getCaseDetail(caseId: number): Promise<CrmCase> {
  const res = await api.get(`/crm/cases/${caseId}`);
  return res.data.data;
}

export async function createCase(input: CreateCaseInput): Promise<CrmCase> {
  const res = await api.post('/crm/cases', input);
  return res.data.data;
}

export async function updateCase(caseId: number, input: UpdateCaseInput): Promise<CrmCase> {
  const res = await api.patch(`/crm/cases/${caseId}`, input);
  return res.data.data;
}

export async function getContactCases(contactId: number): Promise<CrmCase[]> {
  const res = await api.get(`/crm/contacts/${contactId}/cases`);
  return res.data.data || [];
}

export async function createCaseActivity(
  contactId: number,
  caseId: number,
  input: CreateActivityInput
): Promise<CrmActivity> {
  const res = await api.post(`/crm/contacts/${contactId}/cases/${caseId}/activities`, input);
  return res.data.data;
}

// ========== Case Resolutions ==========

export async function getCaseResolutions(triggerMasterId: number): Promise<CaseResolution[]> {
  const res = await api.get(`/crm/resolutions/${triggerMasterId}`);
  return res.data.data || [];
}

export async function getAllCaseResolutions(): Promise<CaseResolution[]> {
  const res = await api.get('/crm/resolutions');
  return res.data.data || [];
}

export async function createCaseResolutionApi(input: {
  trigger_master_id: number; category: string; sub_category: string; label: string; sort_order?: number;
}): Promise<CaseResolution> {
  const res = await api.post('/crm/resolutions', input);
  return res.data.data;
}

export async function updateCaseResolutionApi(id: number, input: {
  category?: string; sub_category?: string; label?: string; sort_order?: number; is_active?: boolean;
}): Promise<CaseResolution> {
  const res = await api.put(`/crm/resolutions/${id}`, input);
  return res.data.data;
}

export async function deleteCaseResolutionApi(id: number): Promise<void> {
  await api.delete(`/crm/resolutions/${id}`);
}

// ========== Journey Steps ==========

export async function getCaseJourneySteps(caseId: number): Promise<CaseJourneyStep[]> {
  const res = await api.get(`/crm/cases/${caseId}/journey`);
  return res.data.data || [];
}

export async function completeJourneyStep(
  caseId: number,
  stepId: number,
  input: CompleteJourneyStepInput
): Promise<CaseJourneyStep> {
  const res = await api.post(`/crm/cases/${caseId}/journey/${stepId}/complete`, input);
  return res.data.data;
}

// ========== Engagement History ==========

export async function getEngagementHistory(contactId: number): Promise<EngagementScoreLogEntry[]> {
  const res = await api.get(`/crm/contacts/${contactId}/engagement-history`);
  return res.data.data || [];
}
