// ─────────────────────────────────────────────────────────────────────────
// Helix mock API router.
//
// Maps every REST endpoint the frontend calls to a response built from the
// in-memory store, in the app's standard envelope:
//   { success, data, pagination?, stats?, meta? }
// A single ordered route table is matched against the normalized request path
// (leading "/api" stripped) so it works across all axios instances.
// ─────────────────────────────────────────────────────────────────────────

import {
  contacts, subscriptions, invoices, activities, tasks, cases, trials,
  triggerMasters, emails, mailboxes, chats, users, products, session,
  type Contact, type SubRow,
} from './store';
import {
  PRODUCTS, USD_TO_INR, daysAgo, daysFromNow, iso, ymd, intBetween, makeRng,
  type Currency,
} from './catalog';
import type { CaseTriggerType } from '../types';

const rng = makeRng(99);

// ─── Envelope helpers ───────────────────────────────────────────────────
interface Reply { status?: number; body: unknown; }
interface Ctx { params: string[]; query: URLSearchParams; body: Record<string, unknown>; }
type Handler = (ctx: Ctx) => Reply;

function ok(data: unknown, extra?: Record<string, unknown>): Reply {
  return { body: { success: true, data, ...(extra || {}) } };
}

function paginate<T>(items: T[], query: URLSearchParams): { data: T[]; pagination: Record<string, number> } {
  const page = parseInt(query.get('page') || '1', 10);
  const pageSize = parseInt(query.get('page_size') || '25', 10);
  const total = items.length;
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    pagination: { page, page_size: pageSize, total_count: total, total_pages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

function sortItems<T>(items: T[], query: URLSearchParams): T[] {
  const sortBy = query.get('sort_by') || query.get('sort');
  const dir = (query.get('sort_direction') || query.get('dir') || 'desc') === 'asc' ? 1 : -1;
  if (!sortBy) return items;
  return [...items].sort((a, b) => {
    const av = (a as Record<string, unknown>)[sortBy];
    const bv = (b as Record<string, unknown>)[sortBy];
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av).localeCompare(String(bv)) * dir;
  });
}

function search<T>(items: T[], query: URLSearchParams, fields: string[]): T[] {
  const q = (query.get('search') || query.get('q') || '').trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) => fields.some((f) => String((it as Record<string, unknown>)[f] ?? '').toLowerCase().includes(q)));
}

function seriesGen(points: number, base: number, variance: number, endDate = new Date()): { date: string; value: number }[] {
  const out: { date: string; value: number }[] = [];
  let v = base;
  for (let i = points - 1; i >= 0; i--) {
    v = Math.max(0, Math.round(v + (rng() - 0.45) * variance));
    out.push({ date: ymd(new Date(endDate.getTime() - i * 86400000 * Math.ceil(30 / points))), value: v });
  }
  return out;
}

// ─── Mappers ────────────────────────────────────────────────────────────
function openCaseFor(contactId: number) {
  return cases.find((k) => k.contact_id === contactId && k.status === 'open');
}

function toUnified(c: Contact) {
  const sub = subscriptions.find((s) => s.contact_id === c.id);
  const openCases = cases.filter((k) => k.contact_id === c.id && k.status === 'open');
  const openTasks = tasks.filter((t) => t.contact_id === c.id && t.status === 'open');
  return {
    contact_id: c.id,
    stripe_customer_id: c.stripe_customer_id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    company: c.company,
    source: c.source,
    contact_status: c.status,
    engagement_score: c.engagement_score,
    currency: c.currency,
    subscription_status: sub ? sub.status : null,
    product_names: c.products.map((p) => p.name).join(', ') || null,
    product_count: c.products.length,
    total_amount: c.mrr || null,
    open_tasks_count: openTasks.length,
    unresolved_triggers_count: openCases.length,
    last_activity_at: c.last_activity_at,
    created_at: c.created_at,
  };
}

function toContactDetail(c: Contact) {
  const sub = subscriptions.find((s) => s.contact_id === c.id);
  return {
    id: c.id,
    stripe_customer_id: c.stripe_customer_id,
    name: c.name,
    email: c.email,
    phone: c.phone,
    phone_secondary: null,
    company: c.company,
    currency: c.currency,
    source: c.source,
    status: c.status,
    engagement_score: c.engagement_score,
    billing_address_line1: null, billing_address_line2: null,
    billing_address_city: null, billing_address_state: null,
    billing_address_postal_code: null, billing_address_country: c.country,
    notes: c.notes,
    stripe_balance: 0,
    stripe_delinquent: c.subKind === 'past_due',
    stripe_created: c.created_at,
    open_tasks_count: tasks.filter((t) => t.contact_id === c.id && t.status === 'open').length,
    unresolved_triggers_count: cases.filter((k) => k.contact_id === c.id && k.status === 'open').length,
    last_activity_at: c.last_activity_at,
    total_spend: (sub?.total_amount ?? 0) * intBetween(rng, 1, 12),
    subscription_count: sub ? 1 : 0,
    api_quotas: c.products.map((p) => ({ api_name: p.name, remaining_quota: intBetween(rng, 100, 9000), total_quota: 10000 })),
    created_by: null,
    created_at: c.created_at,
    updated_at: c.created_at,
  };
}

function subToRow(s: SubRow) {
  const kase = openCaseFor(s.contact_id);
  return {
    ...s,
    open_cases: kase ? 1 : 0,
    case_id: kase?.id ?? null,
    case_trigger_type: kase?.trigger_type ?? null,
    case_assigned_to_name: kase?.assigned_to_name ?? null,
    case_opened_at: kase?.opened_at ?? null,
    case_follow_up_date: kase?.follow_up_date ?? null,
    case_activity_count: kase?.activity_count ?? 0,
    case_last_activity_at: kase?.last_activity_at ?? null,
    case_trigger_master_slug: kase?.trigger_master_slug ?? null,
    case_trigger_master_name: kase?.trigger_master_name ?? null,
    case_trigger_master_severity: kase?.trigger_master_severity ?? null,
  };
}

// ─── Analytics aggregate computations ───────────────────────────────────
function subsByCurrency(currency: Currency) {
  return subscriptions.filter((s) => s.currency === currency);
}

function computeSummary(currency: Currency) {
  const subs = subsByCurrency(currency);
  const active = subs.filter((s) => s.status === 'active');
  const trialing = subs.filter((s) => s.status === 'trialing');
  const mrr = active.reduce((sum, s) => sum + s.total_amount, 0);
  const usdActive = subscriptions.filter((s) => s.currency === 'usd' && s.status === 'active');
  const inrActive = subscriptions.filter((s) => s.currency === 'inr' && s.status === 'active');
  const mrrUsd = usdActive.reduce((sum, s) => sum + s.total_amount, 0);
  const mrrInr = inrActive.reduce((sum, s) => sum + s.total_amount, 0);
  const mrrCombined = mrrUsd + Math.round(mrrInr / USD_TO_INR);
  const customers = contacts.filter((c) => c.currency === currency).length;
  return {
    mrr,
    mrr_combined: mrrCombined,
    arr: mrr * 12,
    arr_combined: mrrCombined * 12,
    mrr_usd_native: mrrUsd,
    mrr_inr_native: mrrInr,
    net_revenue: Math.round(mrr * 0.96),
    churn_rate: 3.4,
    ltv: Math.round(mrr / Math.max(1, active.length) * 28),
    trial_conversion_rate: 41.5,
    arpu: Math.round(mrr / Math.max(1, active.length)),
    active_subscribers: active.length,
    paying_subscribers: active.length,
    trialing_subscribers: trialing.length,
    total_customers: customers,
    currency,
    period: { from: ymd(daysAgo(30)), to: ymd(new Date()) },
    trends: { mrr_change: 6.8, arr_change: 6.8, churn_change: -0.6, subscribers_change: 4.2 },
  };
}

// ─── Route table ────────────────────────────────────────────────────────
const routes: { method: string; re: RegExp; handler: Handler }[] = [];
function add(method: string, pattern: string, handler: Handler) {
  // Convert :param to capture groups; allow optional query string.
  const re = new RegExp('^' + pattern.replace(/:[^/]+/g, '([^/?]+)') + '/?$');
  routes.push({ method: method.toUpperCase(), re, handler });
}

// ── Auth ──
const DEMO_USER = users[0];
add('POST', '/auth/login', () => ok({ token: 'demo-token-helix', user: DEMO_USER }));
add('GET', '/auth/me', () => ok(DEMO_USER));
add('GET', '/auth/users', () => ok(users));
add('POST', '/auth/users', ({ body }) => ok({ id: session.nextContactId(), email: String(body.email || ''), name: String(body.name || ''), role: String(body.role || 'customer_support') }));
add('DELETE', '/auth/users/:id', () => ok({ message: 'deleted' }));
add('PUT', '/auth/change-password', () => ok({ message: 'Password changed' }));
add('POST', '/auth/forgot-password', () => ok({ message: 'If that email exists, a reset link has been sent.' }));
add('POST', '/auth/reset-password', () => ok({ message: 'Password reset successful' }));

// ── Health ──
add('GET', '/health', () => ok({
  status: 'healthy', last_sync: iso(daysAgo(0)), last_event: iso(daysAgo(0)),
  sync_lag_minutes: 2, database: 'connected', stripe: 'connected',
}));

// ── Analytics ──
add('GET', '/analytics/summary', ({ query }) => ok(computeSummary((query.get('currency') as Currency) || 'usd')));

add('GET', '/analytics/series', ({ query }) => {
  const metric = query.get('metric') || 'revenue';
  const base = metric === 'revenue' ? 420000 : metric === 'mrr' ? 380000 : metric === 'subscriptions' ? 120 : 18;
  const variance = base * 0.12;
  return ok({ metric, interval: query.get('interval') || 'daily', series: seriesGen(30, base, variance) });
});

add('GET', '/analytics/cohorts', ({ query }) => {
  const periods = Array.from({ length: 8 }, (_, i) => `M${i}`);
  const cohorts = Array.from({ length: 8 }, (_, i) => {
    const size = intBetween(rng, 18, 60);
    let r = 100;
    const retention = periods.map((_, m) => { if (m === 0) return 100; r = Math.max(20, Math.round(r - intBetween(rng, 4, 14))); return r; });
    const converted = Math.round(size * (0.3 + rng() * 0.2));
    return { cohort_week: ymd(daysAgo((8 - i) * 7)), cohort_size: size, trial_started: size, converted, conversion_rate: Math.round((converted / size) * 100), retention };
  });
  return ok({ cohort_type: query.get('cohort_type') || 'trial', cohorts, periods });
});

add('GET', '/analytics/breakdowns', ({ query }) => {
  const dimension = (query.get('dimension') || 'product') as 'product' | 'plan' | 'currency' | 'interval';
  const currency = (query.get('currency') as Currency) || 'usd';
  const subs = subsByCurrency(currency).filter((s) => s.status === 'active');
  const map = new Map<string, { value: number; count: number }>();
  subs.forEach((s) => {
    const keys = dimension === 'currency' ? [s.currency.toUpperCase()] : dimension === 'interval' ? ['Monthly'] : s.products.split(', ');
    const share = s.total_amount / keys.length;
    keys.forEach((k) => { const e = map.get(k) || { value: 0, count: 0 }; e.value += share; e.count += 1; map.set(k, e); });
  });
  const total = [...map.values()].reduce((s, e) => s + e.value, 0) || 1;
  const items = [...map.entries()].map(([label, e]) => ({ dimension, label, value: Math.round(e.value), percentage: Math.round((e.value / total) * 100), count: e.count })).sort((a, b) => b.value - a.value);
  return ok({ dimension, items, total: Math.round(total) });
});

add('GET', '/analytics/trials', () => {
  const started = trials.length + 8;
  const converted = Math.round(started * 0.42);
  return ok({
    trials_started: started,
    currently_in_trial: trials.filter((t) => t.trial_status === 'trialing').length,
    converted,
    churned_during_trial: started - converted - trials.filter((t) => t.trial_status === 'trialing').length,
    conversion_rate: 42,
    conversion_by_week: Array.from({ length: 6 }, (_, i) => ({ week: ymd(daysAgo((6 - i) * 7)), started: intBetween(rng, 6, 16), converted: intBetween(rng, 2, 8) })),
  });
});

add('GET', '/analytics/products', () => ok(products.map((p) => ({ id: p.id, name: p.name, active: true }))));

add('GET', '/analytics/prices', () => ok(PRODUCTS.flatMap((p) => [
  { id: `price_${p.id}_usd`, nickname: `${p.name} (Monthly)`, currency: 'usd', unit_amount: p.monthlyUsdCents, recurring_interval: 'month', product_name: p.name },
  { id: `price_${p.id}_inr`, nickname: `${p.name} (Monthly)`, currency: 'inr', unit_amount: p.monthlyUsdCents * USD_TO_INR, recurring_interval: 'month', product_name: p.name },
])));

add('GET', '/analytics/one-time-payments', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  const payments = contacts.filter((c) => c.currency === currency).slice(0, 8).map((c, i) => ({
    id: `pi_${i}`, invoice_id: `in_ot_${i}`, customer_id: c.stripe_customer_id || `cus_${i}`,
    customer_name: c.name, customer_email: c.email, description: 'Credits top-up',
    amount: intBetween(rng, 4900, 49900) * (currency === 'inr' ? USD_TO_INR : 1), currency, paid_at: iso(daysAgo(intBetween(rng, 1, 60))),
  }));
  return ok({ total_amount: payments.reduce((s, p) => s + p.amount, 0), total_count: payments.length, currency, payments });
});

// ── Analytics list endpoints (paginated) ──
add('GET', '/analytics/subscriptions/list', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  const status = query.get('status') || 'all';
  let rows = subscriptions.filter((s) => s.currency === currency).map(subToRow);
  const stats = {
    total: rows.length,
    active: rows.filter((r) => r.status === 'active' && !r.cancel_at_period_end).length,
    trialing: rows.filter((r) => r.status === 'trialing').length,
    canceling: rows.filter((r) => r.status === 'active' && r.cancel_at_period_end).length,
    canceled: rows.filter((r) => r.status === 'canceled').length,
  };
  if (status === 'active') rows = rows.filter((r) => r.status === 'active' && !r.cancel_at_period_end);
  else if (status === 'trialing') rows = rows.filter((r) => r.status === 'trialing');
  else if (status === 'canceling') rows = rows.filter((r) => r.status === 'active' && r.cancel_at_period_end);
  else if (status === 'canceled') rows = rows.filter((r) => r.status === 'canceled');
  rows = sortItems(search(rows, query, ['customer_name', 'customer_email', 'products']), query);
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination, stats } };
});

add('GET', '/analytics/customers/list', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  let rows = contacts.filter((c) => c.currency === currency && c.subKind !== 'lead').map(toUnified);
  rows = sortItems(search(rows, query, ['name', 'email', 'company']), query);
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination, stats: { total: rows.length } } };
});

add('GET', '/analytics/products/stats', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  const rows = PRODUCTS.map((p) => {
    const subs = subscriptions.filter((s) => s.currency === currency && s.products.includes(p.name));
    const active = subs.filter((s) => s.status === 'active');
    const trialing = subs.filter((s) => s.status === 'trialing');
    const mrr = active.reduce((sum, s) => sum + Math.round(s.total_amount / Math.max(1, s.product_count)), 0);
    return {
      id: p.id, name: p.name, description: p.blurb, active: true, category: p.category,
      active_customers: active.length, trialing_customers: trialing.length,
      total_customers: subs.length, mrr, arr: mrr * 12,
      unit_amount: currency === 'inr' ? p.monthlyUsdCents * USD_TO_INR : p.monthlyUsdCents, currency,
    };
  });
  const sortQuery = query.get('sort_by') ? query : new URLSearchParams({ sort_by: 'total_customers', sort_direction: 'desc' });
  const sorted = sortItems(search(rows, query, ['name', 'description']), sortQuery);
  const { data, pagination } = paginate(sorted, query);
  return { body: { success: true, data, pagination, stats: { total_products: rows.length } } };
});

add('GET', '/analytics/invoices/list', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  const statusParam = (query.get('status') || '').split(',').filter(Boolean);
  let rows = invoices.filter((iv) => iv.currency === currency);
  if (statusParam.length) rows = rows.filter((iv) => statusParam.includes(iv.status));
  rows = sortItems(search(rows, query, ['customer_name', 'customer_email', 'id']), query.get('sort_by') ? query : new URLSearchParams({ sort_by: 'created', sort_direction: 'desc' }));
  const stats = {
    total: invoices.filter((iv) => iv.currency === currency).length,
    paid: invoices.filter((iv) => iv.currency === currency && iv.status === 'paid').length,
    open: invoices.filter((iv) => iv.currency === currency && iv.status === 'open').length,
  };
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination, stats } };
});

// ── Dashboard metrics ──
add('GET', '/dashboard/payments-summary', () => ok({ succeeded: 1284, failed: 37, refunded: 11, uncaptured: 3, blocked: 2, total_count: 1337 }));
add('GET', '/dashboard/gross-volume', () => { const s = seriesGen(30, 18000, 4000); return ok({ total: s.reduce((a, b) => a + b.value, 0), series: s }); });
add('GET', '/dashboard/net-volume', () => { const s = seriesGen(30, 16500, 3800); return ok({ total: s.reduce((a, b) => a + b.value, 0), series: s }); });
add('GET', '/dashboard/failed-payments', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  return ok(contacts.filter((c) => c.subKind === 'past_due' && c.currency === currency).concat(contacts.filter((c) => c.currency === currency).slice(0, 4)).slice(0, 6).map((c, i) => ({
    id: `pi_fail_${i}`, amount: c.mrr || 14900, currency, customer_email: c.email, customer_name: c.name,
    failure_message: 'Your card was declined.', failure_code: 'card_declined', created: iso(daysAgo(intBetween(rng, 1, 14))),
  })));
});
add('GET', '/dashboard/new-customers', () => { const s = seriesGen(30, 6, 4); return ok({ total: s.reduce((a, b) => a + b.value, 0), series: s }); });
add('GET', '/dashboard/top-customers', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  return ok(contacts.filter((c) => c.currency === currency && c.mrr > 0).sort((a, b) => b.mrr - a.mrr).slice(0, 10).map((c) => ({ id: c.stripe_customer_id || `cus_${c.id}`, name: c.name, email: c.email, total_spend: c.mrr * intBetween(rng, 3, 14) })));
});
add('GET', '/dashboard/invoices-summary', () => ok({ draft: 4, open: 18, paid: 1240, uncollectible: 6, void: 3, total_count: 1271 }));
add('GET', '/dashboard/active-subscribers', () => { const s = seriesGen(30, 240, 12); return ok({ total: s[s.length - 1].value, series: s }); });
add('GET', '/dashboard/successful-payments', () => { const s = seriesGen(30, 42, 10); return ok({ total: s.reduce((a, b) => a + b.value, 0), series: s }); });
add('GET', '/dashboard/spend-per-customer', () => { const s = seriesGen(30, 18900, 2000); return ok({ average: 18900, series: s }); });
add('GET', '/dashboard/revenue-retention', () => {
  const periods = Array.from({ length: 7 }, (_, i) => `M${i}`);
  const cohorts = Array.from({ length: 7 }, (_, i) => {
    const size = intBetween(rng, 12, 40);
    let rev = size * 14900;
    const revenue_by_month = periods.map((_, m) => { if (m > 0) rev = Math.round(rev * (0.9 + rng() * 0.18)); return rev; });
    return { cohort_week: ymd(daysAgo((7 - i) * 30)), cohort_size: size, revenue_by_month };
  });
  return ok({ cohorts, periods });
});
add('GET', '/dashboard/revenue-summary', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  const paid = invoices.filter((iv) => iv.currency === currency && iv.status === 'paid');
  const open = invoices.filter((iv) => iv.currency === currency && iv.status === 'open');
  return ok({
    revenue_collected: paid.reduce((s, iv) => s + iv.amount_paid, 0),
    revenue_invoice_count: paid.length,
    outstanding_amount: open.reduce((s, iv) => s + iv.amount_remaining, 0),
    outstanding_count: open.length,
    outstanding_by_status: [{ status: 'open', amount: open.reduce((s, iv) => s + iv.amount_remaining, 0), count: open.length }],
  });
});
add('GET', '/dashboard/customer-movement', ({ query }) => {
  const currency = (query.get('currency') as Currency) || 'usd';
  const mk = (list: Contact[]) => list.slice(0, 5).map((c) => ({ email: c.email, name: c.name, currency, mrr: c.mrr, date: iso(daysAgo(intBetween(rng, 1, 28))) }));
  const cust = contacts.filter((c) => c.currency === currency && c.mrr > 0);
  return ok({
    fully_new: { customers: mk(cust.slice(0, 5)), total_mrr: cust.slice(0, 5).reduce((s, c) => s + c.mrr, 0), count: 5 },
    upgraded: { customers: mk(cust.slice(5, 8)), total_mrr_gain: 24900, count: 3 },
    downgraded: { customers: mk(cust.slice(8, 10)), total_mrr_loss: 9900, count: 2 },
    same_plan: { customers: mk(cust.slice(10, 14)), mrr: cust.slice(10, 14).reduce((s, c) => s + c.mrr, 0), count: 4 },
    fully_gone: { customers: mk(contacts.filter((c) => c.currency === currency && c.subKind === 'canceled')), total_mrr_lost: 18900, count: 3 },
    came_and_left: { customers: [], total_mrr: 0, count: 0 },
  });
});
add('GET', '/dashboard/trial-funnel', () => ok(Array.from({ length: 6 }, (_, i) => {
  const total = intBetween(rng, 14, 32);
  const converted = Math.round(total * (0.35 + rng() * 0.2));
  const canceled = Math.round(total * 0.2);
  return { month: ymd(daysAgo((6 - i) * 30)).slice(0, 7), total_trials: total, converted, canceled, still_trialing: total - converted - canceled, conversion_rate: Math.round((converted / total) * 100) };
})));
add('GET', '/dashboard/trial-pipeline', () => ok({
  trials,
  stats: {
    total_trials: trials.length,
    activated: trials.filter((t) => t.activation_track !== 'none').length,
    never_activated: trials.filter((t) => t.activation_track === 'none').length,
    hot_leads: trials.filter((t) => t.activation_track === 'hot').length,
    expiring_soon: trials.filter((t) => t.days_remaining <= 3 && t.trial_status === 'trialing').length,
    trialing_count: trials.filter((t) => t.trial_status === 'trialing').length,
    converted_count: trials.filter((t) => t.trial_status === 'converted').length,
    churned_count: trials.filter((t) => t.trial_status === 'churned').length,
    past_due_count: 0,
  },
}));
add('GET', '/dashboard/trial-detail/:id', ({ params }) => {
  const t = trials.find((x) => x.subscription_id === params[0]) || trials[0];
  const kase = t.case_id ? cases.find((k) => k.id === t.case_id) : undefined;
  return ok({
    trial: t, case_id: t.case_id, case_status: kase?.status ?? null, case_resolution: kase?.resolution ?? null,
    case_notes: kase?.notes ?? null, case_opened_at: kase?.opened_at ?? null, case_resolved_at: kase?.resolved_at ?? null,
    trigger_master_id: kase?.trigger_master_id ?? null, trigger_master_slug: kase?.trigger_master_slug ?? null,
    contact_id: t.contact_id, contact_phone: contacts.find((c) => c.id === t.contact_id)?.phone ?? null,
    ai_suggestion: t.ai_suggestion, ai_suggestion_at: iso(daysAgo(0)),
  });
});

// ── CRM: contacts ──
add('GET', '/crm/contacts/search', ({ query }) => {
  const q = (query.get('q') || '').toLowerCase();
  return ok(contacts.filter((c) => `${c.name} ${c.email} ${c.company}`.toLowerCase().includes(q)).slice(0, 8).map((c) => ({ id: c.id, name: c.name, email: c.email, company: c.company, contact_status: c.status })));
});
add('GET', '/crm/contacts', ({ query }) => {
  const contactStatus = query.get('contact_status');
  const hasSignals = query.get('has_signals') === 'true';
  let rows = contacts.map(toUnified);
  if (contactStatus && contactStatus !== 'all') rows = rows.filter((c) => c.contact_status === contactStatus);
  if (hasSignals) rows = rows.filter((c) => c.unresolved_triggers_count > 0);
  rows = sortItems(search(rows, query, ['name', 'email', 'company']), query);
  const stats = {
    total: contacts.length,
    customers: contacts.filter((c) => c.status === 'customer').length,
    leads: contacts.filter((c) => c.status === 'lead' || c.status === 'prospect').length,
    at_risk: contacts.filter((c) => cases.some((k) => k.contact_id === c.id && k.status === 'open')).length,
  };
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination, stats } };
});
add('GET', '/crm/contacts/:id/subscriptions', ({ params }) => {
  const sub = subscriptions.find((s) => s.contact_id === Number(params[0]));
  if (!sub) return ok([]);
  return ok([{ id: sub.id, status: sub.status, product_name: sub.products, product_count: sub.product_count, price_amount: sub.total_amount, price_currency: sub.currency, price_interval: sub.price_interval, current_period_start: sub.current_period_start, current_period_end: sub.current_period_end, trial_start: sub.trial_start, trial_end: sub.trial_end, cancel_at_period_end: sub.cancel_at_period_end, created: sub.created }]);
});
add('GET', '/crm/contacts/:id/invoices', ({ params, query }) => {
  const rows = invoices.filter((iv) => iv.contact_id === Number(params[0])).map((iv) => ({ id: iv.id, status: iv.status, currency: iv.currency, amount_due: iv.amount_due, amount_paid: iv.amount_paid, amount_remaining: iv.amount_remaining, billing_reason: iv.billing_reason, created: iv.created, due_date: iv.due_date, paid_at: iv.paid_at, hosted_invoice_url: iv.hosted_invoice_url }));
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination } };
});
add('GET', '/crm/contacts/:id/activities', ({ params, query }) => {
  const rows = activities.filter((a) => a.contact_id === Number(params[0])).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination } };
});
add('POST', '/crm/contacts/:id/activities', ({ params, body }) => {
  const act = makeActivity(Number(params[0]), body);
  activities.unshift(act);
  return ok(act);
});
add('GET', '/crm/contacts/:id/tasks', ({ params }) => ok(tasks.filter((t) => t.contact_id === Number(params[0]))));
add('POST', '/crm/contacts/:id/tasks', ({ params, body }) => {
  const t: typeof tasks[number] = {
    id: session.nextTaskId(), contact_id: Number(params[0]), title: String(body.title || 'Task'), description: (body.description as string) || null,
    notes: null, type: (body.type as typeof tasks[number]['type']) || 'follow_up', priority: (body.priority as typeof tasks[number]['priority']) || 'medium',
    status: 'open', due_date: (body.due_date as string) || null, completed_at: null, assigned_to: (body.assigned_to as number) || 1,
    assigned_to_name: users.find((u) => u.id === (body.assigned_to as number))?.name || 'Demo Admin', created_by: 1, created_by_name: 'Demo Admin', created_at: iso(new Date()),
  };
  tasks.unshift(t);
  return ok(t);
});
add('PATCH', '/crm/tasks/:id', ({ params, body }) => {
  const t = tasks.find((x) => x.id === Number(params[0]));
  if (t) Object.assign(t, body);
  return ok(t || {});
});
add('DELETE', '/crm/tasks/:id', ({ params }) => { const i = tasks.findIndex((x) => x.id === Number(params[0])); if (i >= 0) tasks.splice(i, 1); return ok({ message: 'deleted' }); });
add('GET', '/crm/contacts/:id/chats', ({ params, query }) => {
  const c = contacts.find((x) => x.id === Number(params[0]));
  const rows = chats.filter((ch) => ch.visitor_email === c?.email);
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination } };
});
add('GET', '/crm/contacts/:id/emails', ({ params, query }) => {
  const rows = emails.filter((e) => e.contact_id === Number(params[0]));
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination } };
});
add('GET', '/crm/contacts/:id/triggers', ({ params }) => ok(cases.filter((k) => k.contact_id === Number(params[0])).map((k) => ({ id: k.id, contact_id: k.contact_id, signal_type: k.trigger_type, severity: k.trigger_master_severity, title: k.trigger_title, description: null, reference_id: null, resolved: k.status === 'resolved', resolved_at: k.resolved_at, detected_at: k.opened_at }))));
add('GET', '/crm/contacts/:id/cases', ({ params }) => ok(cases.filter((k) => k.contact_id === Number(params[0]))));
add('GET', '/crm/contacts/:id/engagement-history', ({ params }) => ok(Array.from({ length: 4 }, (_, i) => ({ id: i + 1, contact_id: Number(params[0]), case_id: null, journey_step_id: null, previous_score: 40 + i * 8, new_score: 48 + i * 8, changed_by: 1, changed_by_name: 'Demo Admin', created_at: iso(daysAgo((4 - i) * 7)) }))));
add('POST', '/crm/contacts/:id/cases/:caseId/activities', ({ params, body }) => {
  const act = makeActivity(Number(params[0]), body);
  act.case_id = Number(params[1]);
  activities.unshift(act);
  return ok(act);
});
add('GET', '/crm/contacts/:id', ({ params }) => {
  const c = contacts.find((x) => x.id === Number(params[0]));
  return c ? ok(toContactDetail(c)) : { status: 404, body: { success: false, error: 'Not found' } };
});
add('PATCH', '/crm/contacts/:id', ({ params, body }) => {
  const c = contacts.find((x) => x.id === Number(params[0]));
  if (c) Object.assign(c, body);
  return c ? ok(toContactDetail(c)) : { status: 404, body: { success: false, error: 'Not found' } };
});
add('POST', '/crm/contacts', ({ body }) => {
  const id = session.nextContactId();
  const c: Contact = {
    id, stripe_customer_id: null, name: String(body.name || 'New Lead'), email: String(body.email || ''),
    phone: (body.phone as string) || null, company: String(body.company || ''), country: 'US', currency: (body.currency as Currency) || 'usd',
    source: (body.source as Contact['source']) || 'manual', status: 'lead', engagement_score: (body.engagement_score as number) ?? 30,
    subKind: 'lead', products: [], mrr: 0, created_at: iso(new Date()), last_activity_at: null, notes: (body.notes as string) || null,
  };
  contacts.unshift(c);
  return ok(toContactDetail(c));
});

// ── CRM: global activities ──
add('GET', '/crm/activities', ({ query }) => {
  let rows = [...activities].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const type = query.get('type');
  if (type) rows = rows.filter((a) => a.type === type);
  rows = search(rows as unknown as Record<string, unknown>[], query, ['subject', 'description', 'created_by_name']) as unknown as typeof rows;
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination } };
});
add('PATCH', '/crm/activities/:id', ({ params, body }) => { const a = activities.find((x) => x.id === Number(params[0])); if (a) Object.assign(a, body); return ok(a || {}); });
add('DELETE', '/crm/activities/:id', ({ params }) => { const i = activities.findIndex((x) => x.id === Number(params[0])); if (i >= 0) activities.splice(i, 1); return ok({ message: 'deleted' }); });
add('POST', '/crm/uploads', () => ok({ url: 'https://files.helixapi.com/demo.png', filename: 'demo.png', original_name: 'demo.png', mime_type: 'image/png', size: 12345 }));

// ── CRM: triggers / detection / masters / resolutions ──
add('POST', '/crm/triggers/:id/resolve', () => ok({ message: 'resolved' }));
add('POST', '/crm/triggers/detect', () => ok({ detected: intBetween(rng, 0, 4), resolved: intBetween(rng, 0, 3), cases_opened: intBetween(rng, 0, 3) }));
add('GET', '/crm/trigger-masters', () => ok(triggerMasters));
add('POST', '/crm/trigger-masters', ({ body }) => { const m = { id: triggerMasters.length + 1, name: String(body.name || ''), slug: String(body.slug || ''), severity: (body.severity as typeof triggerMasters[number]['severity']) || 'info', is_system: false, resolutions: (body.resolutions as string[]) || [], activity_outcomes: [], created_at: iso(new Date()), updated_at: iso(new Date()) }; triggerMasters.push(m); return ok(m); });
add('PATCH', '/crm/trigger-masters/:id', ({ params, body }) => { const m = triggerMasters.find((x) => x.id === Number(params[0])); if (m) Object.assign(m, body); return ok(m || {}); });
add('DELETE', '/crm/trigger-masters/:id', ({ params }) => { const i = triggerMasters.findIndex((x) => x.id === Number(params[0])); if (i >= 0) triggerMasters.splice(i, 1); return ok({ message: 'deleted' }); });
add('GET', '/crm/resolutions/:id', ({ params }) => ok(resolutionsFor(Number(params[0]))));
add('GET', '/crm/resolutions', () => ok(triggerMasters.flatMap((m) => resolutionsFor(m.id))));
add('POST', '/crm/resolutions', ({ body }) => ok({ id: intBetween(rng, 1000, 9999), trigger_master_id: Number(body.trigger_master_id), category: String(body.category || ''), sub_category: String(body.sub_category || ''), label: String(body.label || ''), sort_order: Number(body.sort_order || 0), is_active: true }));
add('PUT', '/crm/resolutions/:id', ({ params, body }) => ok({ id: Number(params[0]), ...body }));
add('DELETE', '/crm/resolutions/:id', () => ok({ message: 'deleted' }));

// ── CRM: cases / daily ops / leads ──
add('GET', '/crm/cases/stats', ({ query }) => {
  const currency = query.get('currency');
  const open = cases.filter((k) => k.status === 'open' && (!currency || k.subscription_currency === currency));
  const counts = triggerMasters.map((m) => ({ trigger_master_id: m.id, name: m.name, slug: m.slug, count: open.filter((k) => k.trigger_master_id === m.id).length }));
  return ok({ trigger_counts: counts, total_open: open.length, flagged: open.filter((k) => k.sad_path_flagged).length });
});
add('GET', '/crm/cases/lead-counts', () => {
  const open = cases.filter((k) => k.status === 'open');
  const signup_pending = open.filter((k) => k.trigger_master_slug === 'signup_pending').length;
  const lets_talk = open.filter((k) => k.trigger_master_slug === 'lets_talk').length;
  const demo_booked = open.filter((k) => k.trigger_master_slug === 'demo_booked').length;
  return ok({ signup_pending, lets_talk, demo_booked, total: signup_pending + lets_talk + demo_booked });
});
add('GET', '/crm/cases/:id', ({ params }) => { const k = cases.find((x) => x.id === Number(params[0])); return k ? ok(k) : { status: 404, body: { success: false, error: 'Not found' } }; });
add('GET', '/crm/cases', ({ query }) => {
  let rows = [...cases];
  const status = query.get('status');
  const tmid = query.get('trigger_master_id');
  const currency = query.get('currency');
  const sad = query.get('sad_path');
  if (status) rows = rows.filter((k) => k.status === status);
  if (tmid) rows = rows.filter((k) => k.trigger_master_id === Number(tmid));
  if (currency) rows = rows.filter((k) => k.subscription_currency === currency);
  if (sad === 'true') rows = rows.filter((k) => k.sad_path_flagged);
  else if (sad === 'exclude') rows = rows.filter((k) => !k.sad_path_flagged);
  rows = search(rows as unknown as Record<string, unknown>[], query, ['contact_name', 'contact_email', 'trigger_master_name']) as unknown as typeof rows;
  rows = sortItems(rows as unknown as Record<string, unknown>[], query) as unknown as typeof rows;
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination } };
});
add('POST', '/crm/cases', ({ body }) => {
  const master = triggerMasters.find((m) => m.id === Number(body.trigger_master_id)) || triggerMasters[0];
  const c = contacts.find((x) => x.id === Number(body.contact_id));
  const k: typeof cases[number] = {
    id: session.nextCaseId(), contact_id: Number(body.contact_id), trigger_id: null, trigger_master_id: master.id, status: 'open',
    resolution: null, resolution_category: null, assigned_to: (body.assigned_to as number) || null, assigned_to_name: users.find((u) => u.id === (body.assigned_to as number))?.name || null,
    notes: (body.notes as string) || null, follow_up_date: null, opened_at: iso(new Date()), resolved_at: null, sad_path_flagged: false,
    sad_path_flagged_at: null, sad_path_reason: null, created_by: 1, created_by_name: 'Demo Admin', created_at: iso(new Date()), updated_at: iso(new Date()),
    contact_name: c?.name ?? null, contact_email: c?.email ?? null, contact_company: c?.company ?? null, trigger_type: master.slug as CaseTriggerType,
    trigger_title: master.name, trigger_master_name: master.name, trigger_master_slug: master.slug, trigger_master_severity: master.severity,
    activity_count: 0, last_activity_at: null, subscription_amount: null, subscription_currency: c?.currency ?? 'usd', product_name: null,
    recurring_interval: null, recurring_interval_count: null, trial_end_date: null, last_payment_date: null, is_first_payment: null, contact_open_case_count: 1,
  };
  cases.unshift(k);
  return ok(k);
});
add('PATCH', '/crm/cases/:id', ({ params, body }) => {
  const k = cases.find((x) => x.id === Number(params[0]));
  if (k) {
    Object.assign(k, body);
    if (body.status === 'resolved' && !k.resolved_at) k.resolved_at = iso(new Date());
  }
  return ok(k || {});
});
add('GET', '/crm/cases/:id/journey', ({ params }) => ok(journeyFor(Number(params[0]))));
add('POST', '/crm/cases/:id/journey/:stepId/complete', ({ params }) => { const steps = journeyFor(Number(params[0])); return ok(steps.find((s) => s.id === Number(params[1])) || steps[0]); });

// ── Email ──
add('GET', '/email/mailboxes', () => ok(mailboxes));
add('GET', '/email/messages/:id', ({ params }) => { const e = emails.find((x) => x.id === Number(params[0])); return e ? ok(e) : { status: 404, body: { success: false, error: 'Not found' } }; });
add('POST', '/email/messages/:id/read', ({ params }) => { const e = emails.find((x) => x.id === Number(params[0])); if (e) e.is_read = true; return ok({ message: 'ok' }); });
add('POST', '/email/messages/:id/unread', ({ params }) => { const e = emails.find((x) => x.id === Number(params[0])); if (e) e.is_read = false; return ok({ message: 'ok' }); });
add('PATCH', '/email/messages/:id/contact', () => ok({ message: 'linked' }));
add('GET', '/email/threads/:threadId', ({ params }) => ok(emails.filter((e) => e.thread_id === params[0])));
add('GET', '/email/unread-count', () => ok({ count: emails.filter((e) => !e.is_read && e.direction === 'inbound').length }));
add('GET', '/email/messages', ({ query }) => {
  let rows = [...emails].sort((a, b) => b.received_at.localeCompare(a.received_at));
  const folder = query.get('folder');
  if (folder) rows = rows.filter((e) => e.folder === folder);
  if (query.get('is_read') === 'false') rows = rows.filter((e) => !e.is_read);
  rows = search(rows as unknown as Record<string, unknown>[], query, ['subject', 'from_name', 'from_address', 'snippet']) as unknown as typeof rows;
  const { data, pagination } = paginate(rows, query);
  return { body: { success: true, data, pagination } };
});
add('POST', '/email/send', ({ body }) => ok(makeSentEmail(body)));
add('POST', '/email/reply', ({ body }) => ok(makeSentEmail(body)));
add('POST', '/email/uploads', () => ok({ url: 'https://files.helixapi.com/demo.pdf', filename: 'demo.pdf', original_name: 'demo.pdf', mime_type: 'application/pdf', size: 23456 }));
add('POST', '/email/mailboxes/:id/sync', () => ok({ message: 'sync started' }));

// ── Live chat ──
add('GET', '/live-chat/summary', ({ query }) => ok(buildLiveChatSummary(query)));

// ── Sync ──
add('GET', '/sync/status', () => ok(syncStatusRows()));
add('GET', '/sync/history', () => ok({ sync_status: syncStatusRows(), reconciliation: reconciliationRows() }));
add('POST', '/sync/active', () => ok({ message: 'Active sync complete' }));
add('POST', '/sync/backfill', () => ok({ message: 'Backfill started' }));
add('POST', '/sync/salesiq', () => ok({ chats: intBetween(rng, 2, 12), feedbacks: intBetween(rng, 0, 4), failures: [] }));
add('POST', '/sync/salesiq-backfill', () => ok({ message: 'Backfill started' }));

// ── Settings ──
add('GET', '/settings/theme', () => ok({ theme: 'indigo' }));
add('PUT', '/settings/theme', ({ body }) => ok({ theme: String(body.theme || 'indigo') }));

// ─── Sub-builders ───────────────────────────────────────────────────────
function makeActivity(contactId: number, body: Record<string, unknown>): typeof activities[number] {
  return {
    id: session.nextActivityId(), contact_id: contactId, case_id: (body.case_id as number) ?? null,
    type: (body.type as typeof activities[number]['type']) || 'note', subject: (body.subject as string) || null,
    description: (body.description as string) || null, outcome: (body.outcome as string) || null,
    attachments: (body.attachments as typeof activities[number]['attachments']) || null,
    occurred_at: (body.occurred_at as string) || iso(new Date()), created_by: 1, created_by_name: 'Demo Admin', created_at: iso(new Date()),
  };
}

function makeSentEmail(body: Record<string, unknown>): typeof emails[number] {
  const to = (body.to as { address: string; name?: string }[]) || [];
  const e: typeof emails[number] = {
    id: session.nextEmailId(), mailbox_id: Number(body.mailbox_id || 1), contact_id: null, message_id: `<sent-${Date.now()}@helixapi.com>`,
    in_reply_to: (body.in_reply_to as string) || null, references_header: (body.references as string) || null, thread_id: `thread-sent-${Date.now()}`,
    from_address: 'support@helixapi.com', from_name: 'Helix Support', to_addresses: to, cc_addresses: null, bcc_addresses: null,
    subject: String(body.subject || ''), body_text: (body.body_text as string) || null, body_html: (body.body_html as string) || null, snippet: String(body.subject || ''),
    direction: 'outbound', is_read: true, has_attachments: false, attachments: null, folder: 'Sent', received_at: iso(new Date()),
    mailbox_email: 'support@helixapi.com', mailbox_display_name: 'Helix Support', contact_name: to[0]?.name, contact_email: to[0]?.address,
    thread_count: 1, sent_by_id: 1, sent_by_name: 'Demo Admin',
  };
  emails.unshift(e);
  return e;
}

function resolutionsFor(masterId: number) {
  const m = triggerMasters.find((x) => x.id === masterId);
  if (!m) return [];
  return (m.resolutions || []).map((label, i) => ({ id: masterId * 100 + i, trigger_master_id: masterId, category: i === 0 ? 'Won' : 'Lost', sub_category: label, label, sort_order: i, is_active: true }));
}

function journeyFor(caseId: number) {
  const titles = ['First touch', 'Discovery', 'Value shown', 'Follow-up', 'Decision'];
  return titles.map((title, i) => ({
    id: caseId * 10 + i, case_id: caseId, template_id: i + 1, step_order: i + 1, title,
    target_date: iso(daysFromNow(i * 2 - 2)), status: (i < 2 ? 'completed' : i === 2 ? 'unlocked' : 'locked') as 'locked' | 'unlocked' | 'completed' | 'skipped',
    completed_at: i < 2 ? iso(daysAgo(4 - i)) : null, completed_by: i < 2 ? 1 : null, completed_by_name: i < 2 ? 'Demo Admin' : null,
    activity_id: null, engagement_score_at_completion: i < 2 ? 40 + i * 10 : null, note: null, created_at: iso(daysAgo(6)), updated_at: iso(daysAgo(1)),
    description: `${title} step`, suggested_outcomes: ['Connected', 'No answer'], engagement_criteria: null,
    activity_type: null, activity_outcome: null, activity_description: null,
  }));
}

function syncStatusRows() {
  return ['products', 'prices', 'customers', 'subscriptions', 'invoices', 'charges', 'payment_intents'].map((entity) => ({
    entity_type: entity, last_sync_at: iso(daysAgo(0)), records_synced: intBetween(rng, 20, 1400), sync_duration_ms: intBetween(rng, 200, 4000),
    status: 'success', error_message: null, updated_at: iso(daysAgo(0)),
  }));
}
function reconciliationRows() {
  return ['subscriptions', 'invoices', 'customers'].map((entity) => ({
    run_date: ymd(daysAgo(1)), entity_type: entity, stripe_count: intBetween(rng, 200, 1400), local_count: intBetween(rng, 200, 1400),
    discrepancy: 0, fixes_applied: 0, status: 'clean', duration_ms: intBetween(rng, 500, 3000),
  }));
}

function buildLiveChatSummary(query: URLSearchParams) {
  const total = chats.length;
  const missed = chats.filter((c) => c.missed_time).length;
  const answered = total - missed;
  const ops = ['Alex Rivera', 'Priya Shah'].map((name, i) => {
    const mine = chats.filter((c) => c.attender_name === name);
    return { id: `op_${i}`, name, email: `${name.split(' ')[0].toLowerCase()}@helixapi.com`, total_chats: mine.length, answered_chats: mine.length, missed_chats: 0, missed_rate: 0, avg_response_seconds: intBetween(rng, 20, 90), avg_chat_duration_seconds: intBetween(rng, 300, 900) };
  });
  return {
    volume: { total_chats: total, answered_chats: answered, missed_chats: missed, leave_messages: intBetween(rng, 2, 8), by_period: seriesGen(14, 8, 4).map((p) => ({ period: p.date, total: p.value, answered: Math.round(p.value * 0.8), missed: Math.round(p.value * 0.2) })) },
    response_times: { avg_first_response_seconds: 48, avg_wait_duration_seconds: 35, avg_chat_duration_seconds: 540, median_first_response_seconds: 40, by_period: seriesGen(14, 48, 12).map((p) => ({ period: p.date, avg_first_response_seconds: p.value, avg_wait_duration_seconds: Math.round(p.value * 0.7), avg_chat_duration_seconds: 540 })) },
    operators: ops,
    feedback: { total_feedbacks: 42, happy: 33, neutral: 6, sad: 3, happy_pct: 79, neutral_pct: 14, sad_pct: 7, recent_comments: [
      { feedback: 'Super fast and helpful, thank you!', rating: 'happy', visitor_name: 'Emma Thompson', attender_name: 'Alex Rivera', created_time: iso(daysAgo(1)) },
      { feedback: 'Got my rate-limit issue sorted in minutes.', rating: 'happy', visitor_name: 'Wei Chen', attender_name: 'Priya Shah', created_time: iso(daysAgo(2)) },
      { feedback: 'Took a while to get a reply.', rating: 'sad', visitor_name: 'Diego Fernández', attender_name: 'Alex Rivera', created_time: iso(daysAgo(3)) },
    ] },
    meta: { date_from: query.get('date_from') || ymd(daysAgo(30)), date_to: query.get('date_to') || ymd(new Date()), fetch_duration_ms: 24, last_sync: iso(daysAgo(0)) },
  };
}

// ─── Public dispatcher ──────────────────────────────────────────────────
export function handleRequest(method: string, path: string, query: URLSearchParams, rawBody: unknown): Reply {
  let body: Record<string, unknown> = {};
  if (rawBody && typeof rawBody === 'string') { try { body = JSON.parse(rawBody); } catch { body = {}; } }
  else if (rawBody && typeof rawBody === 'object') body = rawBody as Record<string, unknown>;

  for (const r of routes) {
    if (r.method !== method.toUpperCase()) continue;
    const m = path.match(r.re);
    if (m) return r.handler({ params: m.slice(1), query, body });
  }
  // Unknown route → benign empty success so nothing breaks on stage.
  // eslint-disable-next-line no-console
  console.debug('[helix-mock] unhandled', method, path);
  return { body: { success: true, data: [], pagination: { page: 1, page_size: 25, total_count: 0, total_pages: 1 } } };
}
