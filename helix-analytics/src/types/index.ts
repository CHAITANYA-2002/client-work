// Auth types

export type UserRole = 'super_admin' | 'customer_support' | 'sales_lite';

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  created_at?: string;
  updated_at?: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

// Analytics API types

export interface AnalyticsSummary {
  mrr: number;                    // Native MRR (currency-specific)
  mrr_combined: number;           // Combined MRR (all currencies converted)
  arr: number;                    // Native ARR
  arr_combined: number;           // Combined ARR
  mrr_usd_native: number;         // MRR from USD subscriptions only
  mrr_inr_native: number;         // MRR from INR subscriptions only
  net_revenue: number;
  churn_rate: number;
  ltv: number;
  trial_conversion_rate: number;
  arpu: number;
  active_subscribers: number;
  paying_subscribers: number;
  trialing_subscribers: number;
  total_customers: number;
  currency: string;
  period: {
    from: string;
    to: string;
  };
  trends: {
    mrr_change: number;
    arr_change: number;
    churn_change: number;
    subscribers_change: number;
  };
}

export interface TimeSeriesPoint {
  date: string;
  value: number;
}

export interface TimeSeriesData {
  metric: string;
  interval: 'daily' | 'weekly' | 'monthly';
  series: TimeSeriesPoint[];
  /** @deprecated Use `series` instead — kept for backwards compat */
  data?: TimeSeriesPoint[];
}

export interface CohortRow {
  cohort_week: string;
  cohort_size: number;
  trial_started: number;
  converted: number;
  conversion_rate: number;
  retention: number[]; // Array of retention percentages by month
}

export interface CohortData {
  cohort_type: 'trial' | 'signup';
  cohorts: CohortRow[];
  periods: string[]; // ["M0", "M1", "M2", ...]
}

export interface BreakdownItem {
  dimension: string;
  label: string;
  value: number;
  percentage: number;
  count: number;
}

export interface BreakdownData {
  dimension: 'product' | 'plan' | 'currency' | 'interval';
  items: BreakdownItem[];
  total: number;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  last_sync: string;
  last_event: string;
  sync_lag_minutes: number;
  database: 'connected' | 'disconnected';
  stripe: 'connected' | 'disconnected';
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: {
    last_sync: string;
    currency: string;
  };
}

// One-time payments types

export type BillingInterval = 'all' | 'monthly' | 'half_yearly' | 'yearly';

export interface OneTimePayment {
  id: string;
  invoice_id: string;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  description: string | null;
  amount: number;
  currency: string;
  paid_at: string;
}

export interface OneTimePaymentsSummary {
  total_amount: number;
  total_count: number;
  currency: string;
  payments: OneTimePayment[];
}

// Filter types

export interface AnalyticsFilters {
  dateFrom: Date | null;
  dateTo: Date | null;
  productId: string | null;
  priceId: string | null;
  currency: 'usd' | 'inr';
  interval: 'daily' | 'weekly' | 'monthly';
  billingInterval: BillingInterval;
  trialOnly: boolean;
}

export interface SelectOption {
  value: string;
  label: string;
}

// Dashboard types (Phase 2)

export interface DashboardPaymentsSummary {
  succeeded: number;
  failed: number;
  refunded: number;
  uncaptured: number;
  blocked: number;
  total_count: number;
}

export interface DashboardVolume {
  total: number;
  series: TimeSeriesPoint[];
}

export interface DashboardFailedPayment {
  id: string;
  amount: number;
  currency: string;
  customer_email: string | null;
  customer_name: string | null;
  failure_message: string | null;
  failure_code: string | null;
  created: string;
}

export interface DashboardNewCustomers {
  total: number;
  series: TimeSeriesPoint[];
}

export interface DashboardTopCustomer {
  id: string;
  name: string | null;
  email: string | null;
  total_spend: number;
}

export interface DashboardInvoicesSummary {
  draft: number;
  open: number;
  paid: number;
  uncollectible: number;
  void: number;
  total_count: number;
}

export interface DashboardActiveSubscribers {
  total: number;
  series: TimeSeriesPoint[];
}

export interface DashboardSuccessfulPayments {
  total: number;
  series: TimeSeriesPoint[];
}

export interface DashboardSpendPerCustomer {
  average: number;
  series: TimeSeriesPoint[];
}

export interface DashboardRevenueRetentionCohort {
  cohort_week: string;
  cohort_size: number;
  revenue_by_month: number[];
}

export interface DashboardRevenueRetention {
  cohorts: DashboardRevenueRetentionCohort[];
  periods: string[];
}

// Customer Movement types

export interface CustomerMovementEntry {
  email: string;
  name: string | null;
  currency: string;
  mrr: number;
  new_mrr?: number;
  date: string;
}

export interface CustomerMovementData {
  fully_new: { customers: CustomerMovementEntry[]; total_mrr: number; count: number };
  upgraded: { customers: CustomerMovementEntry[]; total_mrr_gain: number; count: number };
  downgraded: { customers: CustomerMovementEntry[]; total_mrr_loss: number; count: number };
  same_plan: { customers: CustomerMovementEntry[]; mrr: number; count: number };
  fully_gone: { customers: CustomerMovementEntry[]; total_mrr_lost: number; count: number };
  came_and_left: { customers: CustomerMovementEntry[]; total_mrr: number; count: number };
}

export interface RevenueSummaryData {
  revenue_collected: number;
  revenue_invoice_count: number;
  outstanding_amount: number;
  outstanding_count: number;
  outstanding_by_status: { status: string; amount: number; count: number }[];
}

// Trial Funnel types

export interface TrialFunnelMonth {
  month: string;
  total_trials: number;
  converted: number;
  canceled: number;
  still_trialing: number;
  conversion_rate: number;
}

// Invoice types

export interface Invoice {
  id: string;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  subscription_id: string | null;
  status: string;
  currency: string;
  amount_due: number;
  amount_paid: number;
  amount_remaining: number;
  subtotal: number;
  total: number;
  tax: number;
  billing_reason: string | null;
  collection_method: string | null;
  period_start: string | null;
  period_end: string | null;
  created: string;
  due_date: string | null;
  paid_at: string | null;
  hosted_invoice_url: string | null;
  customer_tax_exempt?: string | null;
  customer_tax_ids?: string | null;
  subscription_status?: string | null;
  subscription_current_period_end?: string | null;
  subscription_trial_start?: string | null;
  subscription_trial_end?: string | null;
  subscription_canceled_at?: string | null;
  subscription_cancel_at_period_end?: boolean;
  subscription_plan?: string | null;
}

export type InvoiceStatus = 'draft' | 'open' | 'paid' | 'uncollectible' | 'void';
export type InvoiceFrequency = 'subscription' | 'one_off';
export type CollectionMethod = 'charge_automatically' | 'send_invoice';

export type BillingReason = 'subscription_cycle' | 'subscription_create' | 'subscription_update' | 'manual';

export interface InvoiceFilters {
  status: InvoiceStatus[];
  createdFrom: Date | null;
  createdTo: Date | null;
  dueDateFrom: Date | null;
  dueDateTo: Date | null;
  frequency: InvoiceFrequency | null;
  collectionMethod: CollectionMethod | null;
  amountDueMin: number | null;
  amountDueMax: number | null;
  paidFrom: Date | null;
  paidTo: Date | null;
  billingReason: BillingReason[];
  customerId: string | null;
  customerLabel: string | null;
  hasTaxInfo: boolean | null;
  nextInvoiceFrom: Date | null;
  nextInvoiceTo: Date | null;
}

// Chart data types

export interface ChartDataPoint {
  name: string;
  value: number;
  [key: string]: string | number;
}

export interface MultiSeriesDataPoint {
  name: string;
  [key: string]: string | number;
}

// Live Chat (Zoho SalesIQ) types

export interface LiveChatVolume {
  total_chats: number;
  answered_chats: number;
  missed_chats: number;
  leave_messages: number;
  by_period: Array<{ period: string; total: number; answered: number; missed: number }>;
}

export interface LiveChatResponseTimes {
  avg_first_response_seconds: number | null;
  avg_wait_duration_seconds: number | null;
  avg_chat_duration_seconds: number | null;
  median_first_response_seconds: number | null;
  by_period: Array<{
    period: string;
    avg_first_response_seconds: number | null;
    avg_wait_duration_seconds: number | null;
    avg_chat_duration_seconds: number | null;
  }>;
}

export interface LiveChatOperator {
  id: string;
  name: string;
  email: string;
  total_chats: number;
  answered_chats: number;
  missed_chats: number;
  missed_rate: number;
  avg_response_seconds: number | null;
  avg_chat_duration_seconds: number | null;
}

export interface LiveChatFeedbackComment {
  feedback: string;
  rating: string;
  visitor_name: string | null;
  attender_name: string | null;
  created_time: string;
}

export interface LiveChatFeedbackSummary {
  total_feedbacks: number;
  happy: number;
  neutral: number;
  sad: number;
  happy_pct: number;
  neutral_pct: number;
  sad_pct: number;
  recent_comments: LiveChatFeedbackComment[];
}

export interface LiveChatSummary {
  volume: LiveChatVolume;
  response_times: LiveChatResponseTimes;
  operators: LiveChatOperator[];
  feedback: LiveChatFeedbackSummary;
  meta: { date_from: string; date_to: string; fetch_duration_ms: number; last_sync?: string };
}

// Pagination types

export interface PaginationMeta {
  page: number;
  page_size: number;
  total_count: number;
  total_pages: number;
}

// CRM types

export type ContactSource = 'stripe' | 'manual' | 'live_chat' | 'demo_request' | 'referral' | 'other';
export type ContactStatus = 'lead' | 'prospect' | 'customer' | 'churned';
export type ActivityType = 'call' | 'email' | 'meeting' | 'note' | 'chat' | 'demo' | 'whatsapp' | 'other';
export type TaskType = 'follow_up' | 'technical' | 'sales' | 'support' | 'onboarding' | 'other';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type CrmTaskStatus = 'open' | 'in_progress' | 'completed' | 'canceled';
export type CaseTriggerType = 'payment_overdue' | 'trialing'
  | 'subscription_canceling' | 'subscription_canceled'
  | 'missed_chat_no_followup'
  | 'signup_pending' | 'lets_talk' | 'demo_booked';
export type CaseTriggerSeverity = 'info' | 'warning' | 'critical';

export interface UnifiedContact {
  contact_id: number;
  stripe_customer_id: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  source: ContactSource;
  contact_status: ContactStatus;
  engagement_score: number | null;
  currency: string | null;
  subscription_status: string | null;
  product_names: string | null;
  product_count: number;
  total_amount: number | null;
  open_tasks_count: number;
  unresolved_triggers_count: number;
  last_activity_at: string | null;
  created_at: string;
}

export interface ContactDetail {
  id: number;
  stripe_customer_id: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  phone_secondary: string | null;
  company: string | null;
  currency: string | null;
  source: ContactSource;
  status: ContactStatus;
  engagement_score: number | null;
  billing_address_line1: string | null;
  billing_address_line2: string | null;
  billing_address_city: string | null;
  billing_address_state: string | null;
  billing_address_postal_code: string | null;
  billing_address_country: string | null;
  notes: string | null;
  stripe_balance: number | null;
  stripe_delinquent: boolean | null;
  stripe_created: string | null;
  open_tasks_count: number;
  unresolved_triggers_count: number;
  last_activity_at: string | null;
  total_spend: number | null;
  subscription_count: number;
  api_quotas: { api_name: string; remaining_quota: number; total_quota: number }[];
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityAttachment {
  url: string;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
}

export interface CrmActivity {
  id: number;
  contact_id: number;
  case_id: number | null;
  type: ActivityType;
  subject: string | null;
  description: string | null;
  outcome: string | null;
  attachments: ActivityAttachment[] | null;
  occurred_at: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
  case_trigger_master_name?: string | null;
  case_status?: string | null;
}

export interface CrmTask {
  id: number;
  contact_id: number;
  title: string;
  description: string | null;
  notes: string | null;
  type: TaskType;
  priority: TaskPriority;
  status: CrmTaskStatus;
  due_date: string | null;
  completed_at: string | null;
  assigned_to: number | null;
  assigned_to_name: string | null;
  created_by: number;
  created_by_name: string;
  created_at: string;
}

export interface CrmCaseTrigger {
  id: number;
  contact_id: number;
  signal_type: CaseTriggerType;
  severity: CaseTriggerSeverity;
  title: string;
  description: string | null;
  reference_id: string | null;
  resolved: boolean;
  resolved_at: string | null;
  detected_at: string;
}

export interface CaseTriggerMaster {
  id: number;
  name: string;
  slug: string;
  severity: CaseTriggerSeverity;
  is_system: boolean;
  resolutions: string[] | null;
  activity_outcomes: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface CaseResolution {
  id: number;
  trigger_master_id: number;
  category: string;
  sub_category: string;
  label: string;
  sort_order: number;
  is_active: boolean;
}

// Case types

export type CaseStatus = 'open' | 'resolved';

export interface CrmCase {
  id: number;
  contact_id: number;
  trigger_id: number | null;
  trigger_master_id: number | null;
  status: CaseStatus;
  resolution: string | null;
  resolution_category: string | null;
  assigned_to: number | null;
  assigned_to_name: string | null;
  notes: string | null;
  follow_up_date: string | null;
  opened_at: string;
  resolved_at: string | null;
  // Sad path flags
  sad_path_flagged: boolean;
  sad_path_flagged_at: string | null;
  sad_path_reason: string | null;
  created_by: number;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  contact_name: string | null;
  contact_email: string | null;
  contact_company: string | null;
  trigger_type: CaseTriggerType | null;
  trigger_title: string | null;
  trigger_master_name: string | null;
  trigger_master_slug: string | null;
  trigger_master_severity: CaseTriggerSeverity | null;
  activity_count: number;
  last_activity_at: string | null;
  // Subscription-enriched fields for Daily Ops
  subscription_amount: number | null;
  subscription_currency: string | null;
  product_name: string | null;
  recurring_interval: string | null;
  recurring_interval_count: number | null;
  trial_end_date: string | null;
  last_payment_date: string | null;
  is_first_payment: boolean | null;
  contact_open_case_count: number;
}

export interface DailyOpsStats {
  trigger_counts: { trigger_master_id: number; name: string; slug: string; count: number }[];
  total_open: number;
  flagged: number;
}

export interface CreateCaseInput {
  contact_id: number;
  trigger_master_id: number;
  trigger_id?: number;
  assigned_to?: number;
  notes?: string;
}

export interface UpdateCaseInput {
  status?: CaseStatus;
  resolution?: string;
  resolution_category?: string;
  assigned_to?: number | null;
  notes?: string | null;
  follow_up_date?: string | null;
}

// Journey Step types

export type JourneyStepStatus = 'locked' | 'unlocked' | 'completed' | 'skipped';

export interface CaseJourneyStep {
  id: number;
  case_id: number;
  template_id: number;
  step_order: number;
  title: string;
  target_date: string;
  status: JourneyStepStatus;
  completed_at: string | null;
  completed_by: number | null;
  completed_by_name: string | null;
  activity_id: number | null;
  engagement_score_at_completion: number | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  // Joined from template
  description: string | null;
  suggested_outcomes: string[] | null;
  engagement_criteria: Record<string, string> | null;
  // Joined from activity
  activity_type: string | null;
  activity_outcome: string | null;
  activity_description: string | null;
}

export interface CompleteJourneyStepInput {
  engagement_score: number;
  activity_type: ActivityType;
  activity_description: string;
  outcome?: string;
  note?: string;
}

export interface EngagementScoreLogEntry {
  id: number;
  contact_id: number;
  case_id: number | null;
  journey_step_id: number | null;
  previous_score: number | null;
  new_score: number;
  changed_by: number | null;
  changed_by_name: string | null;
  created_at: string;
}

export interface ContactSubscription {
  id: string;
  status: string;
  product_name: string;
  product_count: number;
  price_amount: number;
  price_currency: string;
  price_interval: string;
  current_period_start: string;
  current_period_end: string;
  trial_start: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
  created: string;
}

export interface ContactInvoice {
  id: string;
  status: string;
  currency: string;
  amount_due: number;
  amount_paid: number;
  amount_remaining: number;
  billing_reason: string | null;
  created: string;
  due_date: string | null;
  paid_at: string | null;
  hosted_invoice_url: string | null;
}

export interface CreateLeadInput {
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  currency?: string;
  source: ContactSource;
  notes?: string;
  engagement_score?: number;
}

export interface UpdateContactInput {
  name?: string;
  email?: string;
  phone?: string;
  phone_secondary?: string;
  company?: string;
  engagement_score?: number | null;
  status?: ContactStatus;
  notes?: string;
  billing_address_line1?: string;
  billing_address_line2?: string;
  billing_address_city?: string;
  billing_address_state?: string;
  billing_address_postal_code?: string;
  billing_address_country?: string;
}

export interface CreateActivityInput {
  type: ActivityType;
  subject?: string;
  description?: string;
  outcome?: string;
  occurred_at?: string;
  case_id?: number;
  attachments?: ActivityAttachment[];
}

export interface UpdateActivityInput {
  type?: ActivityType;
  subject?: string | null;
  description?: string | null;
  outcome?: string | null;
  attachments?: ActivityAttachment[] | null;
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  notes?: string;
  type: TaskType;
  priority?: TaskPriority;
  due_date?: string;
  assigned_to?: number;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  notes?: string | null;
  type?: TaskType;
  priority?: TaskPriority;
  status?: CrmTaskStatus;
  due_date?: string | null;
  assigned_to?: number | null;
}

// Customer Chat (SalesIQ) types

export interface CustomerChat {
  chat_id: string;
  chatinitiated_time: string;
  pickup_time: string | null;
  end_time: string | null;
  missed_time: string | null;
  chat_duration: number | null;
  waited_duration: number | null;
  attender_name: string | null;
  visitor_name: string | null;
  visitor_email: string | null;
  question: string | null;
  department_name: string | null;
  country_code: string | null;
}

// Email types

export type EmailDirection = 'inbound' | 'outbound';

export interface EmailAddress {
  address: string;
  name?: string;
}

export interface CrmEmailMailbox {
  id: number;
  email_address: string;
  display_name: string;
  is_active: boolean;
  folders_to_sync: string[];
  last_sync_at: string | null;
}

export interface CrmEmail {
  id: number;
  mailbox_id: number;
  contact_id: number | null;
  message_id: string;
  in_reply_to: string | null;
  references_header: string | null;
  thread_id: string | null;
  from_address: string;
  from_name: string | null;
  to_addresses: EmailAddress[];
  cc_addresses: EmailAddress[] | null;
  bcc_addresses: EmailAddress[] | null;
  subject: string | null;
  body_text: string | null;
  body_html: string | null;
  snippet: string | null;
  direction: EmailDirection;
  is_read: boolean;
  has_attachments: boolean;
  attachments: ActivityAttachment[] | null;
  folder: string;
  received_at: string;
  mailbox_email?: string;
  mailbox_display_name?: string;
  contact_name?: string;
  contact_email?: string;
  // Thread aggregation (only in list view)
  thread_count?: number;
  // Which dashboard user sent this outbound email
  sent_by_id?: number | null;
  sent_by_name?: string | null;
}

export interface SendEmailInput {
  mailbox_id: number;
  to: EmailAddress[];
  cc?: EmailAddress[];
  bcc?: EmailAddress[];
  subject: string;
  body_html: string;
  body_text?: string;
  in_reply_to?: string;
  references?: string;
  attachments?: ActivityAttachment[];
}

// Theme types

export type ThemePreset = 'amber' | 'blue' | 'emerald' | 'rose' | 'violet' | 'cyan' | 'indigo' | 'orange';

export interface ThemeShades {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
}

// ─── Trial Pipeline ─────────────────────────────────────────────────

export type ActivationTrack = 'hot' | 'active' | 'low' | 'none';
export type TrialOutcome = 'trialing' | 'converted' | 'churned' | 'past_due';

export interface TrialApiUsage {
  api_id: number;
  api_name: string;
  total_calls: number;
}

export interface TrialPipelineRow {
  subscription_id: string;
  customer_id: string;
  customer_name: string | null;
  customer_email: string | null;
  products: string | null;
  plan_amount: number;
  currency: string | null;
  trial_start: string | null;
  trial_end: string | null;
  trial_day_number: number;
  trial_total_days: number;
  days_remaining: number;
  total_api_calls: number;
  calls_today: number;
  first_call_date: string | null;
  last_call_date: string | null;
  api_breakdown: TrialApiUsage[];
  activation_track: ActivationTrack;
  trial_status: TrialOutcome;
  case_id: number | null;
  case_assigned_to_name: string | null;
  case_follow_up_date: string | null;
  case_activity_count: number;
  last_activity_date: string | null;
  contact_id: number | null;
  ai_suggestion: string | null;
}

export interface TrialPipelineStats {
  total_trials: number;
  activated: number;
  never_activated: number;
  hot_leads: number;
  expiring_soon: number;
  trialing_count: number;
  converted_count: number;
  churned_count: number;
  past_due_count: number;
}

export interface TrialPipelineData {
  trials: TrialPipelineRow[];
  stats: TrialPipelineStats;
}

export interface TrialDetailData {
  trial: TrialPipelineRow;
  case_id: number | null;
  case_status: string | null;
  case_resolution: string | null;
  case_notes: string | null;
  case_opened_at: string | null;
  case_resolved_at: string | null;
  trigger_master_id: number | null;
  trigger_master_slug: string | null;
  contact_id: number | null;
  contact_phone: string | null;
  ai_suggestion: string | null;
  ai_suggestion_at: string | null;
}
