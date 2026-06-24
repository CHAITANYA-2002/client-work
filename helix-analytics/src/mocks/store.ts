// ─────────────────────────────────────────────────────────────────────────
// Helix in-memory demo store.
//
// Builds one coherent dataset (contacts → subscriptions → invoices → trials →
// cases → activities → emails → chats) from the catalog, and exposes typed
// accessors + mutators. Mutations during a demo (add lead, log activity, send
// email, resolve case) write back here, so the UI feels live for the session.
// ─────────────────────────────────────────────────────────────────────────

import type {
  CrmActivity, CrmTask, CrmCase, CaseTriggerMaster, CrmEmail, CrmEmailMailbox,
  CustomerChat, TrialPipelineRow, ActivationTrack, TrialOutcome, ContactStatus,
  ContactSource, CaseTriggerSeverity, CaseTriggerType, ActivityType,
} from '../types';
import {
  PRODUCTS, PEOPLE, DEMO_USERS, REP_NAMES, makeRng, pick, intBetween,
  daysAgo, daysFromNow, iso, priceIn, emailFor,
  type Currency, type HelixProduct,
} from './catalog';

const rng = makeRng(20260624);

// ─── Internal contact model (superset of list + detail shapes) ──────────
type SubKind = 'active' | 'trialing' | 'canceling' | 'canceled' | 'past_due' | 'lead';

export interface Contact {
  id: number;
  stripe_customer_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  company: string;
  country: string;
  currency: Currency;
  source: ContactSource;
  status: ContactStatus;
  engagement_score: number | null;
  subKind: SubKind;
  products: HelixProduct[];
  mrr: number;              // smallest unit, native currency (0 for leads)
  created_at: string;
  last_activity_at: string | null;
  notes: string | null;
}

// ─── Trigger masters ────────────────────────────────────────────────────
const TRIGGER_DEFS: { slug: CaseTriggerType; name: string; severity: CaseTriggerSeverity; resolutions: string[] }[] = [
  { slug: 'payment_overdue', name: 'Payment Overdue', severity: 'critical', resolutions: ['Payment recovered', 'Card updated', 'Wrote off', 'Churned'] },
  { slug: 'trialing', name: 'Trialing', severity: 'info', resolutions: ['Converted to paid', 'Extended trial', 'Trial expired'] },
  { slug: 'subscription_canceling', name: 'Subscription Canceling', severity: 'warning', resolutions: ['Saved — stayed', 'Downgraded', 'Let go'] },
  { slug: 'subscription_canceled', name: 'Subscription Canceled', severity: 'warning', resolutions: ['Won back', 'Lost — competitor', 'Lost — budget', 'Lost — no use-case'] },
  { slug: 'missed_chat_no_followup', name: 'Missed Chat — No Follow-up', severity: 'warning', resolutions: ['Followed up', 'Reached out', 'Could not reach'] },
  { slug: 'signup_pending', name: 'Signup Pending', severity: 'info', resolutions: ['Started trial', 'Not interested', 'No response'] },
  { slug: 'lets_talk', name: "Let's Talk", severity: 'info', resolutions: ['Qualified', 'Demo booked', 'Not a fit'] },
  { slug: 'demo_booked', name: 'Demo Booked', severity: 'info', resolutions: ['Demo done — won', 'Demo done — nurturing', 'No-show'] },
];

export const triggerMasters: CaseTriggerMaster[] = TRIGGER_DEFS.map((t, i) => ({
  id: i + 1,
  name: t.name,
  slug: t.slug,
  severity: t.severity,
  is_system: true,
  resolutions: t.resolutions,
  activity_outcomes: ['Connected', 'No answer', 'Left voicemail', 'Replied', 'No response'],
  created_at: iso(daysAgo(200)),
  updated_at: iso(daysAgo(30)),
}));

function masterBySlug(slug: CaseTriggerType): CaseTriggerMaster {
  return triggerMasters.find((m) => m.slug === slug)!;
}

// ─── Build contacts ─────────────────────────────────────────────────────
// Deterministic bucketing so the demo looks identical every load.
const SUB_PLAN: SubKind[] = [
  'active', 'active', 'active', 'trialing', 'canceled', 'active', 'past_due',
  'active', 'trialing', 'active', 'canceling', 'active', 'canceled', 'active',
  'trialing', 'active', 'active', 'canceling', 'active', 'canceled', 'past_due',
  'active', 'active', 'canceled', 'lead', 'lead', 'active', 'trialing', 'active',
  'lead', 'active', 'canceling', 'active', 'lead', 'active', 'trialing', 'canceled',
  'active', 'lead', 'active', 'lead', 'active', 'canceled', 'active', 'trialing',
  'active', 'lead', 'active',
];

function statusFor(kind: SubKind): ContactStatus {
  if (kind === 'lead') return rng() > 0.5 ? 'lead' : 'prospect';
  if (kind === 'canceled') return 'churned';
  return 'customer';
}
function sourceFor(kind: SubKind): ContactSource {
  if (kind === 'lead') return pick(rng, ['demo_request', 'live_chat', 'referral', 'manual'] as ContactSource[]);
  return 'stripe';
}

export const contacts: Contact[] = PEOPLE.map((p, i) => {
  const kind = SUB_PLAN[i % SUB_PLAN.length];
  const nProducts = kind === 'lead' ? (rng() > 0.6 ? 1 : 0) : intBetween(rng, 1, 2);
  const products: HelixProduct[] = [];
  for (let k = 0; k < nProducts; k++) {
    const prod = pick(rng, PRODUCTS);
    if (!products.includes(prod)) products.push(prod);
  }
  const mrr = kind === 'lead' ? 0 : products.reduce((s, pr) => s + priceIn(p.currency, pr.monthlyUsdCents), 0);
  const createdDaysAgo = intBetween(rng, 5, 720);
  const hasPhone = p.currency === 'inr' || rng() > 0.5;
  const lastActDays = kind === 'lead' ? intBetween(rng, 0, 9) : intBetween(rng, 0, 40);
  return {
    id: 1000 + i,
    stripe_customer_id: kind === 'lead' ? null : `cus_${(10000 + i).toString(36)}HLX`,
    name: p.name,
    email: emailFor(p.name, p.company),
    phone: hasPhone ? `+${p.currency === 'inr' ? '91 9' : '1 4'}${intBetween(rng, 1000000, 9999999)}` : null,
    company: p.company,
    country: p.country,
    currency: p.currency,
    source: sourceFor(kind),
    status: statusFor(kind),
    engagement_score: kind === 'lead' ? intBetween(rng, 10, 70) : intBetween(rng, 25, 95),
    subKind: kind,
    products,
    mrr,
    created_at: iso(daysAgo(createdDaysAgo)),
    last_activity_at: rng() > 0.15 ? iso(daysAgo(lastActDays)) : null,
    notes: null,
  };
});

let contactSeq = 2000;
let activitySeq = 5000;
let taskSeq = 6000;
let caseSeq = 7000;
let emailSeq = 8000;

// ─── Subscriptions (one per non-lead contact) ───────────────────────────
export interface SubRow {
  id: string;
  contact_id: number;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  status: string;
  products: string;
  product_count: number;
  total_amount: number;
  currency: Currency;
  price_interval: string;
  current_period_start: string;
  current_period_end: string;
  trial_start: string | null;
  trial_end: string | null;
  cancel_at_period_end: boolean;
  created: string;
  canceled_at: string | null;
  ended_at: string | null;
}

export const subscriptions: SubRow[] = contacts
  .filter((c) => c.subKind !== 'lead')
  .map((c, i) => {
    const created = daysAgo(intBetween(rng, 20, 700));
    const isTrial = c.subKind === 'trialing';
    const periodStart = isTrial ? created : daysAgo(intBetween(rng, 1, 28));
    const periodEnd = isTrial ? daysFromNow(intBetween(rng, 1, 12)) : daysFromNow(intBetween(rng, 2, 28));
    const canceled = c.subKind === 'canceled';
    const canceledAt = canceled ? daysAgo(intBetween(rng, 1, 60)) : null;
    return {
      id: `sub_${(20000 + i).toString(36)}HLX`,
      contact_id: c.id,
      customer_id: c.stripe_customer_id!,
      customer_name: c.name,
      customer_email: c.email,
      status: c.subKind === 'canceling' ? 'active' : (c.subKind === 'canceled' ? 'canceled' : c.subKind),
      products: c.products.map((p) => p.name).join(', ') || PRODUCTS[0].name,
      product_count: Math.max(1, c.products.length),
      total_amount: c.mrr || PRODUCTS[0].monthlyUsdCents,
      currency: c.currency,
      price_interval: 'month',
      current_period_start: iso(periodStart),
      current_period_end: iso(periodEnd),
      trial_start: isTrial ? iso(created) : null,
      trial_end: isTrial ? iso(periodEnd) : null,
      cancel_at_period_end: c.subKind === 'canceling',
      created: iso(created),
      canceled_at: canceledAt ? iso(canceledAt) : null,
      ended_at: canceledAt ? iso(canceledAt) : null,
    };
  });

function subForContact(contactId: number): SubRow | undefined {
  return subscriptions.find((s) => s.contact_id === contactId);
}

// ─── Invoices ───────────────────────────────────────────────────────────
export interface InvoiceRow {
  id: string;
  contact_id: number | null;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  subscription_id: string | null;
  status: string;
  currency: Currency;
  amount_due: number;
  amount_paid: number;
  amount_remaining: number;
  subtotal: number;
  total: number;
  tax: number;
  billing_reason: string;
  collection_method: string;
  period_start: string;
  period_end: string;
  created: string;
  due_date: string | null;
  paid_at: string | null;
  hosted_invoice_url: string | null;
}

export const invoices: InvoiceRow[] = [];
subscriptions.forEach((s, si) => {
  const months = intBetween(rng, 1, 6);
  for (let m = 0; m < months; m++) {
    const created = daysAgo(intBetween(rng, 1, 360));
    const isLast = m === 0;
    const overdue = isLast && (contacts.find((c) => c.id === s.contact_id)?.subKind === 'past_due');
    const status = overdue ? 'open' : (isLast && rng() > 0.85 ? 'open' : 'paid');
    const amount = s.total_amount;
    invoices.push({
      id: `in_${(30000 + invoices.length).toString(36)}HLX`,
      contact_id: s.contact_id,
      customer_id: s.customer_id,
      customer_name: s.customer_name,
      customer_email: s.customer_email,
      subscription_id: s.id,
      status,
      currency: s.currency,
      amount_due: amount,
      amount_paid: status === 'paid' ? amount : 0,
      amount_remaining: status === 'paid' ? 0 : amount,
      subtotal: amount,
      total: amount,
      tax: 0,
      billing_reason: m === months - 1 ? 'subscription_create' : 'subscription_cycle',
      collection_method: 'charge_automatically',
      period_start: iso(created),
      period_end: iso(new Date(created.getTime() + 30 * 86400000)),
      created: iso(created),
      due_date: iso(new Date(created.getTime() + 7 * 86400000)),
      paid_at: status === 'paid' ? iso(new Date(created.getTime() + 86400000)) : null,
      hosted_invoice_url: `https://pay.helixapi.com/invoice/${si}_${m}`,
    });
  }
});

// ─── Activities (seed a few per customer-ish contact) ───────────────────
const ACTIVITY_TYPES: ActivityType[] = ['call', 'email', 'whatsapp', 'meeting', 'note', 'chat'];
const ACTIVITY_OUTCOMES = ['Connected', 'No answer', 'Replied', 'Sent', 'No response', 'Interested'];

export const activities: CrmActivity[] = [];
contacts.forEach((c) => {
  if (c.last_activity_at === null) return;
  const n = intBetween(rng, 0, 3);
  for (let k = 0; k < n; k++) {
    const u = pick(rng, DEMO_USERS);
    const type = pick(rng, ACTIVITY_TYPES);
    activities.push({
      id: ++activitySeq,
      contact_id: c.id,
      case_id: null,
      type,
      subject: pick(rng, ['Intro call', 'Follow-up', 'Onboarding help', 'Pricing question', 'Trial check-in', 'Renewal nudge']),
      description: pick(rng, ['Shared quickstart + docs link.', 'Walked through the endpoint.', 'Discussed volume pricing.', 'Answered integration question.', 'Left a voicemail, will retry.']),
      outcome: rng() > 0.4 ? pick(rng, ACTIVITY_OUTCOMES) : null,
      attachments: null,
      occurred_at: iso(daysAgo(intBetween(rng, 0, 30))),
      created_by: u.id,
      created_by_name: u.name,
      created_at: iso(daysAgo(intBetween(rng, 0, 30))),
    });
  }
});

// ─── Tasks (a few open tasks) ───────────────────────────────────────────
export const tasks: CrmTask[] = [];
contacts.slice(0, 20).forEach((c) => {
  if (rng() > 0.5) return;
  const u = pick(rng, DEMO_USERS);
  tasks.push({
    id: ++taskSeq,
    contact_id: c.id,
    title: pick(rng, ['Send pricing', 'Schedule onboarding call', 'Follow up on trial', 'Share integration guide', 'Win-back outreach']),
    description: null,
    notes: null,
    type: pick(rng, ['follow_up', 'sales', 'onboarding', 'support'] as CrmTask['type'][]),
    priority: pick(rng, ['low', 'medium', 'high'] as CrmTask['priority'][]),
    status: 'open',
    due_date: iso(daysFromNow(intBetween(rng, 0, 7))),
    completed_at: null,
    assigned_to: u.id,
    assigned_to_name: u.name,
    created_by: 1,
    created_by_name: 'Demo Admin',
    created_at: iso(daysAgo(intBetween(rng, 1, 10))),
  });
});

// ─── Cases (open + resolved, enriched for Daily Ops / Subscriptions) ────
function triggerForKind(kind: SubKind, source: ContactSource): CaseTriggerType {
  switch (kind) {
    case 'past_due': return 'payment_overdue';
    case 'trialing': return 'trialing';
    case 'canceling': return 'subscription_canceling';
    case 'canceled': return 'subscription_canceled';
    case 'lead':
      if (source === 'demo_request') return 'demo_booked';
      if (source === 'live_chat') return 'missed_chat_no_followup';
      if (source === 'referral') return 'lets_talk';
      return 'signup_pending';
    default: return 'trialing';
  }
}

export const cases: CrmCase[] = [];
contacts.forEach((c) => {
  // Customers with active healthy subs mostly have no open case.
  if (c.subKind === 'active' && rng() > 0.25) return;
  const slug = triggerForKind(c.subKind, c.source);
  const master = masterBySlug(slug);
  const sub = subForContact(c.id);
  const u = rng() > 0.25 ? pick(rng, DEMO_USERS.filter((d) => REP_NAMES.includes(d.name))) : null;
  const resolved = rng() > 0.7;
  const openedAt = daysAgo(intBetween(rng, 0, 40));
  const acts = activities.filter((a) => a.contact_id === c.id);
  cases.push({
    id: ++caseSeq,
    contact_id: c.id,
    trigger_id: null,
    trigger_master_id: master.id,
    status: resolved ? 'resolved' : 'open',
    resolution: resolved ? pick(rng, master.resolutions || ['Resolved']) : null,
    resolution_category: resolved ? 'Resolved' : null,
    assigned_to: u?.id ?? null,
    assigned_to_name: u?.name ?? null,
    notes: null,
    follow_up_date: resolved ? null : (rng() > 0.4 ? iso(daysFromNow(intBetween(rng, -3, 6))) : null),
    opened_at: iso(openedAt),
    resolved_at: resolved ? iso(daysAgo(intBetween(rng, 0, 10))) : null,
    sad_path_flagged: !resolved && rng() > 0.85,
    sad_path_flagged_at: null,
    sad_path_reason: null,
    created_by: 1,
    created_by_name: 'Demo Admin',
    created_at: iso(openedAt),
    updated_at: iso(openedAt),
    contact_name: c.name,
    contact_email: c.email,
    contact_company: c.company,
    trigger_type: slug,
    trigger_title: master.name,
    trigger_master_name: master.name,
    trigger_master_slug: master.slug,
    trigger_master_severity: master.severity,
    activity_count: acts.length,
    last_activity_at: c.last_activity_at,
    subscription_amount: sub?.total_amount ?? null,
    subscription_currency: sub?.currency ?? c.currency,
    product_name: c.products.map((p) => p.name).join(', ') || null,
    recurring_interval: sub ? 'month' : null,
    recurring_interval_count: sub ? 1 : null,
    trial_end_date: sub?.trial_end ?? null,
    last_payment_date: sub ? iso(daysAgo(intBetween(rng, 1, 30))) : null,
    is_first_payment: rng() > 0.7,
    contact_open_case_count: 1,
  });
});

function caseForContact(contactId: number): CrmCase | undefined {
  return cases.find((k) => k.contact_id === contactId && k.status === 'open');
}

// ─── Trials pipeline ────────────────────────────────────────────────────
export const trials: TrialPipelineRow[] = contacts
  .filter((c) => c.subKind === 'trialing' || (c.subKind === 'canceled' && rng() > 0.6))
  .map((c) => {
    const sub = subForContact(c.id)!;
    const totalDays = 14;
    const dayNum = intBetween(rng, 2, 13);
    const apiCalls = intBetween(rng, 0, 8000);
    const activation: ActivationTrack = apiCalls === 0 ? 'none' : apiCalls > 3000 ? 'hot' : apiCalls > 500 ? 'active' : 'low';
    const status: TrialOutcome = c.subKind === 'canceled' ? 'churned' : 'trialing';
    const kase = caseForContact(c.id);
    const breakdown = c.products.map((p, i) => ({ api_id: i + 1, api_name: p.name, total_calls: Math.floor(apiCalls / Math.max(1, c.products.length)) }));
    return {
      subscription_id: sub.id,
      customer_id: c.stripe_customer_id!,
      customer_name: c.name,
      customer_email: c.email,
      products: c.products.map((p) => p.name).join(', ') || PRODUCTS[0].name,
      plan_amount: sub.total_amount,
      currency: c.currency,
      trial_start: sub.trial_start,
      trial_end: sub.trial_end,
      trial_day_number: dayNum,
      trial_total_days: totalDays,
      days_remaining: Math.max(0, totalDays - dayNum),
      total_api_calls: apiCalls,
      calls_today: activation === 'none' ? 0 : intBetween(rng, 0, 300),
      first_call_date: apiCalls > 0 ? sub.trial_start : null,
      last_call_date: apiCalls > 0 ? iso(daysAgo(intBetween(rng, 0, 3))) : null,
      api_breakdown: breakdown,
      activation_track: activation,
      trial_status: status,
      case_id: kase?.id ?? null,
      case_assigned_to_name: kase?.assigned_to_name ?? null,
      case_follow_up_date: kase?.follow_up_date ?? null,
      case_activity_count: kase?.activity_count ?? 0,
      last_activity_date: c.last_activity_at,
      contact_id: c.id,
      ai_suggestion: activation === 'none'
        ? `Trial ends in ${Math.max(0, totalDays - dayNum)}d, never activated (0 calls). Call today to find the blocker.`
        : activation === 'hot'
        ? `Hot trial (${apiCalls.toLocaleString()} calls). Push to close — send the upgrade link today.`
        : `Healthy usage (${apiCalls.toLocaleString()} calls). Keep nurturing toward a paid plan.`,
    };
  });

// ─── Emails + mailbox ───────────────────────────────────────────────────
export const mailboxes: CrmEmailMailbox[] = [
  { id: 1, email_address: 'support@helixapi.com', display_name: 'Helix Support', is_active: true, folders_to_sync: ['INBOX', 'Sent'], last_sync_at: iso(daysAgo(0)) },
  { id: 2, email_address: 'sales@helixapi.com', display_name: 'Helix Sales', is_active: true, folders_to_sync: ['INBOX', 'Sent'], last_sync_at: iso(daysAgo(0)) },
];

export const emails: CrmEmail[] = [];
contacts.slice(0, 26).forEach((c, i) => {
  const inbound = rng() > 0.4;
  const u = pick(rng, DEMO_USERS);
  const subject = pick(rng, ['Question about rate limits', 'Pricing for higher volume', 'Trial extension?', 'Integration help', 'Invoice query', 'Getting started with Helix']);
  emails.push({
    id: ++emailSeq,
    mailbox_id: 1,
    contact_id: c.id,
    message_id: `<msg-${i}@helixapi.com>`,
    in_reply_to: null,
    references_header: null,
    thread_id: `thread-${i}`,
    from_address: inbound ? c.email : 'support@helixapi.com',
    from_name: inbound ? c.name : 'Helix Support',
    to_addresses: [inbound ? { address: 'support@helixapi.com', name: 'Helix Support' } : { address: c.email, name: c.name }],
    cc_addresses: null,
    bcc_addresses: null,
    subject,
    body_text: `Hi,\n\n${pick(rng, ['Could you share volume pricing for the Forecast API?', 'We are hitting rate limits on the Vision API — can we raise them?', 'Loving the Document AI trial, how do we upgrade?', 'I have a question about the Geocoding response format.'])}\n\nThanks,\n${inbound ? c.name : 'Helix Support'}`,
    body_html: null,
    snippet: 'Could you share more details…',
    direction: inbound ? 'inbound' : 'outbound',
    is_read: rng() > 0.5,
    has_attachments: false,
    attachments: null,
    folder: inbound ? 'INBOX' : 'Sent',
    received_at: iso(daysAgo(intBetween(rng, 0, 20))),
    mailbox_email: 'support@helixapi.com',
    mailbox_display_name: 'Helix Support',
    contact_name: c.name,
    contact_email: c.email,
    thread_count: 1,
    sent_by_id: inbound ? null : u.id,
    sent_by_name: inbound ? null : u.name,
  });
});

// ─── Chats (SalesIQ) ────────────────────────────────────────────────────
export const chats: CustomerChat[] = [];
contacts.slice(0, 30).forEach((c, i) => {
  const missed = rng() > 0.75;
  const init = daysAgo(intBetween(rng, 0, 40));
  chats.push({
    chat_id: `chat-${i}`,
    chatinitiated_time: iso(init),
    pickup_time: missed ? null : iso(new Date(init.getTime() + 60000)),
    end_time: missed ? null : iso(new Date(init.getTime() + 600000)),
    missed_time: missed ? iso(init) : null,
    chat_duration: missed ? null : intBetween(rng, 120, 1200),
    waited_duration: intBetween(rng, 5, 180),
    attender_name: missed ? null : pick(rng, REP_NAMES),
    visitor_name: c.name,
    visitor_email: c.email,
    question: pick(rng, ['How do I authenticate?', 'What are the rate limits?', 'Do you support webhooks?', 'Pricing for 1M calls?']),
    department_name: 'Support',
    country_code: c.country,
  });
});

// ─── Mutable session helpers (used by handlers for write endpoints) ─────
export const session = {
  nextContactId: () => ++contactSeq,
  nextActivityId: () => ++activitySeq,
  nextTaskId: () => ++taskSeq,
  nextCaseId: () => ++caseSeq,
  nextEmailId: () => ++emailSeq,
};

export const users = DEMO_USERS;
export const products = PRODUCTS;
export { rng as storeRng };
