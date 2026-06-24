// Mock data for the Multi-Pipeline CRM demo (/pipeline-demo).
// Frontend-only prototype. No backend, no API. Realistic values drawn from the
// Helix demo catalog (Forecast / Vision / Geocoding APIs, Document AI,
// Enrichment, Sentiment, Stream APIs). Safe to delete if the demo is retired.

export type PipelineId = 'inquiry' | 'signup' | 'trial' | 'winback';

export type Currency = 'usd' | 'inr';

export type ActivityType = 'call' | 'email' | 'whatsapp' | 'meeting' | 'note' | 'demo';

export interface MockActivity {
  type: ActivityType;
  subject?: string;
  outcome?: string;
  description?: string;
  date: string; // ISO
  by: string;
}

export interface MockApiUsage {
  api_name: string;
  total_calls: number;
}

// Shared base fields across every pipeline case.
interface BaseCase {
  id: number;
  caseNo: string;
  contactName: string;
  email: string;
  phone?: string;
  country?: string;
  stage: string;
  assignedTo: string | null;
  activities: MockActivity[];
  aiSuggestion: string;
}

export interface InquiryCase extends BaseCase {
  inquiryType: 'lets_talk' | 'demo';
  message: string;
  when: string; // demo time or submission time, ISO
  productInterest?: string;
}

// Rubric the nightly AI agent scores each conversation against (all standards).
export type QualityFlag = 'unanswered_question' | 'wrong_info' | 'broken_promise' | 'negative_sentiment';
export interface QualityScore {
  overall: number; // 1-5
  tone: number; // 1-5 (tone / professionalism)
  accuracy: number; // 1-5 (info correctness)
  relevance: number; // 1-5 (answered the customer's actual ask)
  playbook: number; // 1-5 (followed the expected flow)
  answeredAsk: boolean; // did we address what they asked
  promiseKept: boolean | null; // null = no promise was made
  sentiment: 'positive' | 'neutral' | 'negative';
  flags: QualityFlag[];
  note: string; // one-line "what to do better"
}

// Quality -> conversion correlation (mock, for the founder drill-down).
export const CONVERSION_BY_QUALITY = { highPct: 41, lowPct: 9 };

export interface SignupCase extends BaseCase {
  productInterest: string;
  leadScore: number; // 0-100
  daysSinceSignup: number;
  signupDate: string; // ISO
  sourceSite: string;
  firstResponseMins: number | null; // signup -> first agent touch; null = unattended
  attendedVia: ActivityType | null; // channel of first touch
  needsFollowUpToday: boolean; // hot/warm lead due for a follow-up today
  followUpOverdueDays?: number; // >0 = follow-up is this many days overdue
  followUpDate: string | null;
  quality: QualityScore | null; // AI-rated; null if not yet attended
}

// Response-time standards (minutes). Colour flips on these.
export const TARGETS = {
  firstResponseMins: 120, // < 2h
  chatResponseMins: 5, // < 5 min
  avgResponseMins: 240, // < 4h
};

// Last-7-day trends for the founder view (most recent day last).
export const TREND_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const RESPONSE_TREND_MINS = [232, 205, 188, 174, 196, 158, 142]; // avg first response per day
export const QUALITY_TREND = [3.2, 3.4, 3.3, 3.6, 3.7, 3.9, 4.1]; // avg quality (1-5) per day

// Speed -> conversion correlation (the founder "wow" stat).
export const CONVERSION_BY_SPEED = {
  underTargetPct: 46, // leads answered within target convert at this rate
  overTargetPct: 11, // leads answered late convert at this rate
};

// Lens 1 (Funnel Health): period-level signup funnel (illustrative totals).
export const SIGNUP_FUNNEL = {
  signups: 64,
  attended: 48,
  engaged: 27,
  trialStarted: 14,
};
export const CONVERSION = { currentPct: 22, prevPct: 28 }; // signup -> trial
export const LOST_COLD = 9; // signups aged out with no trial
export const SIGNUP_VOLUME_TREND = [6, 9, 7, 11, 8, 12, 10]; // signups/day, last 7d

// Lens 3 (Money): monthly value (USD-equivalent, smallest unit) per product interest.
export const PRODUCT_MRR: Record<string, number> = {
  'Forecast API': 14900,
  'Vision API': 7900,
  'Geocoding API': 3900,
  'Document AI': 14900,
  'Translation API': 1900,
  'Sentiment API': 7900,
  'Enrichment API': 4900,
  'Stream API': 1900,
  'Not chosen': 0,
};
export const LOST_MRR_COLD = 41200; // monthly value lost to cold/aged signups (smallest unit)

export interface TrialCase extends BaseCase {
  status: 'trialing' | 'converted' | 'churned' | 'past_due';
  products: string;
  planAmount: number; // smallest unit (cents / paisa)
  currency: Currency;
  trialDay: number;
  totalDays: number;
  daysRemaining: number;
  trialStart: string; // ISO
  trialEnd: string; // ISO
  apiCalls: number;
  callsToday: number;
  firstCall: string | null;
  lastCall: string | null;
  apiBreakdown: MockApiUsage[];
  activation: 'hot' | 'active' | 'low' | 'none';
  followUpDate: string | null; // ISO, next scheduled follow-up
}

export interface WinbackCase extends BaseCase {
  hadProduct: string;
  mrrLost: number; // smallest unit
  currency: Currency;
  daysSinceCancel: number;
  cancelDate: string; // ISO
  cancelReason?: string;
}

const REPS = ['Alex Rivera', 'Priya Shah'];

// ─────────────────────────────────────────────────────────────────────────
// 1. SALES INQUIRY
// ─────────────────────────────────────────────────────────────────────────
export const inquiryCases: InquiryCase[] = [
  {
    id: 9001,
    caseNo: 'CASE-9001',
    contactName: 'Olivia Hartmann',
    email: 'olivia@starlitapps.io',
    phone: '+1 415 555 0148',
    country: 'US',
    stage: 'New',
    assignedTo: null,
    inquiryType: 'demo',
    message: 'Booked a 30-min demo. Building a forecasting feature for a wellness app, ~50k MAU.',
    when: '2026-06-02T14:30:00Z',
    productInterest: 'Forecast API',
    aiSuggestion: 'Demo booked for Jun 2. Confirm the slot and prep a Forecast API walkthrough focused on personalised reports.',
    activities: [],
  },
  {
    id: 9002,
    caseNo: 'CASE-9002',
    contactName: 'Rohan Mehta',
    email: 'rohan@marketly.io',
    phone: '+91 98200 11234',
    country: 'IN',
    stage: 'Qualified',
    assignedTo: 'Alex Rivera',
    inquiryType: 'lets_talk',
    message: 'Contact form: "Need entity matching + daily geocoding for a marketplace product. Pricing for 100k calls/mo?"',
    when: '2026-05-29T09:10:00Z',
    productInterest: 'Document AI, Maps API',
    aiSuggestion: 'High-intent marketplace use-case. Send volume pricing for Document AI + Geocoding and offer a call this week.',
    activities: [
      { type: 'email', subject: 'Re: Pricing for 100k calls', date: '2026-05-29T11:00:00Z', by: 'Alex Rivera', description: 'Shared tiered pricing, asked for a call.' },
    ],
  },
  {
    id: 9003,
    caseNo: 'CASE-9003',
    contactName: 'Camille Dubois',
    email: 'camille@astrolune.fr',
    country: 'FR',
    stage: 'Demo Done',
    assignedTo: 'Priya Shah',
    inquiryType: 'demo',
    message: 'Demo completed. Interested in streaming + matching endpoints for a French analytics product.',
    when: '2026-05-27T16:00:00Z',
    productInterest: 'Stream API, Matching API',
    aiSuggestion: 'Demo went well. Send trial link for Stream + Matching and follow up in 2 days.',
    activities: [
      { type: 'demo', subject: 'Product demo', outcome: 'positive', date: '2026-05-27T16:00:00Z', by: 'Priya Shah', description: 'Liked the response structure. Wants to test the matching score.' },
    ],
  },
  {
    id: 9004,
    caseNo: 'CASE-9004',
    contactName: 'Daniel Osei',
    email: 'daniel@nkrumahdigital.com',
    country: 'GH',
    stage: 'Negotiation',
    assignedTo: 'Alex Rivera',
    inquiryType: 'lets_talk',
    message: 'Asked for a startup discount on Sentiment API. Pre-revenue but launching in 3 weeks.',
    when: '2026-05-25T08:45:00Z',
    productInterest: 'Sentiment API',
    aiSuggestion: 'Price-sensitive startup. Offer the builder rate (25% / 6 months) on Sentiment API to close.',
    activities: [
      { type: 'call', subject: 'Intro call', outcome: 'interested', date: '2026-05-25T10:00:00Z', by: 'Alex Rivera' },
      { type: 'email', subject: 'Startup pricing', date: '2026-05-26T09:00:00Z', by: 'Alex Rivera', description: 'Sent the builder-rate offer.' },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────
// 2. SIGNUP (registered, no trial)
// ─────────────────────────────────────────────────────────────────────────
export const signupCases: SignupCase[] = [
  {
    id: 8101,
    caseNo: 'CASE-8101',
    contactName: 'Gurpreet Kaur',
    email: 'gurpreetgp4934@gmail.com',
    phone: '+91 99887 65432',
    country: 'IN',
    stage: 'New',
    assignedTo: null,
    productInterest: 'Forecast API',
    leadScore: 78,
    daysSinceSignup: 1,
    signupDate: '2026-06-03T07:35:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: null,
    attendedVia: null,
    needsFollowUpToday: true,
    followUpDate: '2026-06-04T00:00:00Z',
    quality: null,
    aiSuggestion: 'Hot signup (78). Picked Forecast API, our top tier, yesterday. Unattended. Call/WA today to help them start a trial.',
    activities: [],
  },
  {
    id: 8102,
    caseNo: 'CASE-8102',
    contactName: 'Francisco Dias',
    email: 'franciscogdias@gmail.com',
    country: 'PT',
    stage: 'Contacted',
    assignedTo: 'Alex Rivera',
    productInterest: 'Geocoding API',
    leadScore: 52,
    daysSinceSignup: 3,
    signupDate: '2026-06-01T07:35:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: 265,
    attendedVia: 'whatsapp',
    needsFollowUpToday: true,
    followUpDate: '2026-06-04T00:00:00Z',
    quality: { overall: 3, tone: 4, accuracy: 4, relevance: 2, playbook: 4, answeredAsk: false, promiseKept: null, sentiment: 'neutral', flags: ['unanswered_question'], note: 'Good intro but did not address their pricing question.' },
    aiSuggestion: 'Warm signup (52). Sent a getting-started WA. Follow up to nudge them into a Geocoding API trial.',
    activities: [
      { type: 'whatsapp', subject: 'Getting started', date: '2026-06-01T12:00:00Z', by: 'Alex Rivera', description: 'Shared quickstart + trial link.' },
    ],
  },
  {
    id: 8103,
    caseNo: 'CASE-8103',
    contactName: 'Anupama Das',
    email: 'danupama275@gmail.com',
    country: 'IN',
    stage: 'Engaged',
    assignedTo: 'Priya Shah',
    productInterest: 'Translation API',
    leadScore: 44,
    daysSinceSignup: 4,
    signupDate: '2026-05-31T06:38:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: 82,
    attendedVia: 'email',
    needsFollowUpToday: false,
    followUpDate: '2026-06-05T00:00:00Z',
    quality: { overall: 4, tone: 5, accuracy: 4, relevance: 4, playbook: 4, answeredAsk: true, promiseKept: null, sentiment: 'positive', flags: [], note: 'Warm and helpful; could have suggested a specific plan.' },
    aiSuggestion: 'Warm (44). Replied with interest but no trial yet. Offer a quick onboarding call to convert to trial.',
    activities: [
      { type: 'email', subject: 'Welcome to Helix', date: '2026-05-31T08:00:00Z', by: 'Priya Shah' },
      { type: 'email', subject: 'Re: Welcome', outcome: 'replied', date: '2026-06-01T05:00:00Z', by: 'Priya Shah', description: 'Asked which plan fits a small analytics dashboard.' },
    ],
  },
  {
    id: 8104,
    caseNo: 'CASE-8104',
    contactName: 'Siddharth Kumar',
    email: 'digitalsid27@gmail.com',
    country: 'IN',
    stage: 'New',
    assignedTo: null,
    productInterest: 'Not chosen',
    leadScore: 22,
    daysSinceSignup: 8,
    signupDate: '2026-05-27T11:15:00Z',
    sourceSite: 'secondary site',
    firstResponseMins: null,
    attendedVia: null,
    needsFollowUpToday: false,
    followUpDate: null,
    quality: null,
    aiSuggestion: 'Cold (22). No product picked, signed up 8 days ago. Low priority. Send a single drip email.',
    activities: [],
  },
  {
    id: 8105,
    caseNo: 'CASE-8105',
    contactName: 'Olive Ridley',
    email: 'oliveridleymediaaa@gmail.com',
    country: 'IN',
    stage: 'Contacted',
    assignedTo: 'Alex Rivera',
    productInterest: 'Document AI',
    leadScore: 61,
    daysSinceSignup: 5,
    signupDate: '2026-05-30T14:10:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: 50,
    attendedVia: 'whatsapp',
    needsFollowUpToday: false,
    followUpDate: '2026-06-06T00:00:00Z',
    quality: { overall: 4, tone: 4, accuracy: 4, relevance: 4, playbook: 4, answeredAsk: true, promiseKept: null, sentiment: 'neutral', flags: [], note: 'Solid. Personalise the next message to their data use-case.' },
    aiSuggestion: 'Warm (61). Interested in Document AI (high value). Follow up with use-case examples to push a trial.',
    activities: [
      { type: 'whatsapp', subject: 'Intro', date: '2026-05-30T15:00:00Z', by: 'Alex Rivera' },
    ],
  },
  {
    id: 8106,
    caseNo: 'CASE-8106',
    contactName: 'Dmytro Ponomarchuk',
    email: 'dima.ponomarchuk1998@gmail.com',
    country: 'UA',
    stage: 'New',
    assignedTo: null,
    productInterest: 'Enrichment API',
    leadScore: 33,
    daysSinceSignup: 2,
    signupDate: '2026-06-02T21:20:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: null,
    attendedVia: null,
    needsFollowUpToday: false,
    followUpDate: null,
    quality: null,
    aiSuggestion: 'Cold/Warm edge (33). Entry-tier interest. Send quickstart email; escalate only if they engage.',
    activities: [],
  },
  {
    id: 8107,
    caseNo: 'CASE-8107',
    contactName: 'Aarav Sharma',
    email: 'aarav.sharma@gmail.com',
    phone: '+91 90123 45678',
    country: 'IN',
    stage: 'Engaged',
    assignedTo: 'Alex Rivera',
    productInterest: 'Translation API',
    leadScore: 58,
    daysSinceSignup: 2,
    signupDate: '2026-06-02T09:00:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: 35,
    attendedVia: 'email',
    needsFollowUpToday: false,
    followUpDate: '2026-06-05T00:00:00Z',
    quality: { overall: 5, tone: 5, accuracy: 5, relevance: 5, playbook: 5, answeredAsk: true, promiseKept: true, sentiment: 'positive', flags: [], note: 'Excellent: fast, accurate, answered every question.' },
    aiSuggestion: 'Warm (58), responded fast. Keep momentum with a use-case example and a trial nudge.',
    activities: [
      { type: 'email', subject: 'Welcome + quickstart', outcome: 'replied', date: '2026-06-02T09:35:00Z', by: 'Alex Rivera', description: 'Answered integration + pricing in one reply.' },
    ],
  },
  {
    id: 8108,
    caseNo: 'CASE-8108',
    contactName: 'Lucia Romano',
    email: 'lucia@astroitalia.it',
    country: 'IT',
    stage: 'Contacted',
    assignedTo: 'Priya Shah',
    productInterest: 'Vision API',
    leadScore: 49,
    daysSinceSignup: 3,
    signupDate: '2026-06-01T10:00:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: 180,
    attendedVia: 'call',
    needsFollowUpToday: false,
    followUpOverdueDays: 1,
    followUpDate: '2026-05-28T00:00:00Z',
    quality: { overall: 3, tone: 4, accuracy: 3, relevance: 2, playbook: 2, answeredAsk: false, promiseKept: false, sentiment: 'neutral', flags: ['unanswered_question', 'broken_promise'], note: 'Did not answer the pricing question; promised a follow-up email that was not sent.' },
    aiSuggestion: 'Warm (49). Call done but pricing question still open. Send the promised pricing email today.',
    activities: [
      { type: 'call', subject: 'Intro call', outcome: 'reached', date: '2026-06-01T13:00:00Z', by: 'Priya Shah', description: 'Discussed use-case; pricing follow-up pending.' },
    ],
  },
  {
    id: 8109,
    caseNo: 'CASE-8109',
    contactName: 'Wei Chen',
    email: 'wei.chen@forecast.sg',
    phone: '+65 8123 4567',
    country: 'SG',
    stage: 'Engaged',
    assignedTo: 'Alex Rivera',
    productInterest: 'Sentiment API',
    leadScore: 67,
    daysSinceSignup: 1,
    signupDate: '2026-06-03T04:00:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: 20,
    attendedVia: 'whatsapp',
    needsFollowUpToday: true,
    followUpDate: '2026-06-04T00:00:00Z',
    quality: { overall: 4, tone: 4, accuracy: 5, relevance: 4, playbook: 4, answeredAsk: true, promiseKept: null, sentiment: 'positive', flags: [], note: 'Quick and accurate. Confirm timezone for the follow-up call.' },
    aiSuggestion: 'Hot (67), responded in 20 min. Follow up today to convert to a Sentiment API trial.',
    activities: [
      { type: 'whatsapp', subject: 'Welcome', outcome: 'replied', date: '2026-06-03T04:20:00Z', by: 'Alex Rivera' },
    ],
  },
  {
    id: 8110,
    caseNo: 'CASE-8110',
    contactName: 'Priya Nair',
    email: 'priya.nair@gmail.com',
    country: 'IN',
    stage: 'Contacted',
    assignedTo: 'Priya Shah',
    productInterest: 'Document AI',
    leadScore: 71,
    daysSinceSignup: 2,
    signupDate: '2026-06-02T07:00:00Z',
    sourceSite: 'helixapi.com',
    firstResponseMins: 360,
    attendedVia: 'email',
    needsFollowUpToday: false,
    followUpOverdueDays: 2,
    followUpDate: '2026-05-27T00:00:00Z',
    quality: { overall: 2, tone: 3, accuracy: 2, relevance: 2, playbook: 2, answeredAsk: false, promiseKept: null, sentiment: 'negative', flags: ['unanswered_question', 'negative_sentiment'], note: 'Generic templated reply, no personalisation, slow first response (6h) on a hot lead.' },
    aiSuggestion: 'Hot (71) but slow + generic first reply. Overdue follow-up. Send a personalised Document AI message NOW.',
    activities: [
      { type: 'email', subject: 'Welcome to Helix', outcome: 'no_response', date: '2026-06-02T13:00:00Z', by: 'Priya Shah' },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────
// 3. TRIAL
// ─────────────────────────────────────────────────────────────────────────
export const trialCases: TrialCase[] = [
  {
    id: 7201,
    caseNo: 'CASE-7201',
    contactName: 'Namit Kewat',
    email: 'namitkewat@gmail.com',
    phone: '+91 90000 12345',
    country: 'IN',
    stage: 'Evaluating',
    assignedTo: 'Alex Rivera',
    status: 'trialing',
    products: 'Document AI, Forecast API',
    planAmount: 29800,
    currency: 'usd',
    trialDay: 5,
    totalDays: 14,
    daysRemaining: 9,
    trialStart: '2026-05-25T10:34:00Z',
    trialEnd: '2026-06-08T10:34:00Z',
    apiCalls: 18,
    callsToday: 3,
    firstCall: '2026-05-25T12:00:00Z',
    lastCall: '2026-06-03T09:00:00Z',
    apiBreakdown: [
      { api_name: 'Document AI', total_calls: 12 },
      { api_name: 'Forecast API', total_calls: 6 },
    ],
    activation: 'low',
    followUpDate: '2026-06-05T00:00:00Z',
    aiSuggestion: 'High-value multi-product trial ($298/mo), low usage (18 calls). Offer an onboarding call to deepen testing.',
    activities: [
      { type: 'email', subject: 'FUP#1 Trialling Experience', date: '2026-05-25T11:00:00Z', by: 'Alex Rivera' },
      { type: 'email', subject: 'FUP#2 Trialling Experience', outcome: 'no_response', date: '2026-05-28T10:00:00Z', by: 'Alex Rivera' },
    ],
  },
  {
    id: 7202,
    caseNo: 'CASE-7202',
    contactName: 'Vivek Jagadale',
    email: 'info@giftedgenes.us',
    country: 'US',
    stage: 'Negotiation',
    assignedTo: 'Alex Rivera',
    status: 'trialing',
    products: 'Translation API',
    planAmount: 1900,
    currency: 'usd',
    trialDay: 10,
    totalDays: 14,
    daysRemaining: 4,
    trialStart: '2026-05-20T12:06:00Z',
    trialEnd: '2026-06-03T12:06:00Z',
    apiCalls: 4880,
    callsToday: 210,
    firstCall: '2026-05-20T13:00:00Z',
    lastCall: '2026-06-03T08:00:00Z',
    apiBreakdown: [
      { api_name: 'Enrichment API', total_calls: 4665 },
      { api_name: 'Translation API', total_calls: 215 },
    ],
    activation: 'hot',
    followUpDate: '2026-06-02T00:00:00Z',
    aiSuggestion: 'Hot lead (4,880 calls), trial ends in 4d, team engaged. Push to close, send the upgrade link today.',
    activities: [
      { type: 'whatsapp', subject: 'FUP#1 Trial started', date: '2026-05-20T13:30:00Z', by: 'Alex Rivera' },
      { type: 'whatsapp', subject: 'FUP#2 Trialling experience', outcome: 'interested', date: '2026-05-26T10:00:00Z', by: 'Alex Rivera', description: 'Very happy with response times. Asked about annual pricing.' },
      { type: 'whatsapp', subject: 'FUP#3 Trialling experience', date: '2026-05-29T09:00:00Z', by: 'Alex Rivera' },
    ],
  },
  {
    id: 7203,
    caseNo: 'CASE-7203',
    contactName: 'Divya AN',
    email: 'anuradhaastronaut@gmail.com',
    country: 'IN',
    stage: 'Evaluating',
    assignedTo: 'Priya Shah',
    status: 'trialing',
    products: 'Document AI',
    planAmount: 999900,
    currency: 'inr',
    trialDay: 7,
    totalDays: 14,
    daysRemaining: 8,
    trialStart: '2026-05-23T08:17:00Z',
    trialEnd: '2026-06-06T08:17:00Z',
    apiCalls: 226,
    callsToday: 12,
    firstCall: '2026-05-23T09:00:00Z',
    lastCall: '2026-06-03T07:00:00Z',
    apiBreakdown: [{ api_name: 'Document AI', total_calls: 226 }],
    activation: 'active',
    followUpDate: '2026-06-04T00:00:00Z',
    aiSuggestion: 'High-value (₹9,999/mo), healthy usage (226 calls), team engaged. Strong candidate, keep nurturing toward close.',
    activities: [
      { type: 'whatsapp', subject: 'FUP#1 Trialling Experience', date: '2026-05-25T10:00:00Z', by: 'Priya Shah' },
      { type: 'whatsapp', subject: 'FUP#2 Trialling Experience', date: '2026-05-28T10:00:00Z', by: 'Priya Shah' },
    ],
  },
  {
    id: 7204,
    caseNo: 'CASE-7204',
    contactName: 'Brittany Vonow',
    email: 'brittany.vonow@the-sun.co.uk',
    country: 'GB',
    stage: 'Activating',
    assignedTo: 'Alex Rivera',
    status: 'trialing',
    products: 'Enrichment API',
    planAmount: 4900,
    currency: 'usd',
    trialDay: 35,
    totalDays: 37,
    daysRemaining: 2,
    trialStart: '2026-04-24T15:54:00Z',
    trialEnd: '2026-05-31T08:23:00Z',
    apiCalls: 0,
    callsToday: 0,
    firstCall: null,
    lastCall: null,
    apiBreakdown: [],
    activation: 'none',
    followUpDate: '2026-05-28T00:00:00Z',
    aiSuggestion: 'Trial ends in 2d, never activated (0 calls), last contact 7d ago. Final rescue, call/WA today to find the blocker.',
    activities: [
      { type: 'email', subject: 'FUP#4 Trialling Experience', outcome: 'no_response', date: '2026-05-19T08:00:00Z', by: 'Alex Rivera' },
      { type: 'email', subject: 'FUP#5 Trialling Experience', date: '2026-05-22T08:00:00Z', by: 'Alex Rivera', description: 'She replied she will start testing soon.' },
    ],
  },
  {
    id: 7205,
    caseNo: 'CASE-7205',
    contactName: 'Jonathan Kreutzer',
    email: 'hal.lovemelt@zerospace.co',
    country: 'DE',
    stage: 'Won',
    assignedTo: 'Alex Rivera',
    status: 'converted',
    products: 'Geocoding API, Document AI',
    planAmount: 18800,
    currency: 'usd',
    trialDay: 14,
    totalDays: 14,
    daysRemaining: 0,
    trialStart: '2026-05-13T09:00:00Z',
    trialEnd: '2026-05-27T09:00:00Z',
    apiCalls: 108,
    callsToday: 0,
    firstCall: '2026-05-13T10:00:00Z',
    lastCall: '2026-05-27T08:00:00Z',
    apiBreakdown: [
      { api_name: 'Geocoding API', total_calls: 70 },
      { api_name: 'Document AI', total_calls: 38 },
    ],
    activation: 'active',
    followUpDate: null,
    aiSuggestion: 'Converted on May 27 ($188/mo). Send a welcome/onboarding note and watch for an upsell in 30 days.',
    activities: [
      { type: 'call', subject: 'Closing call', outcome: 'converted', date: '2026-05-26T11:00:00Z', by: 'Alex Rivera', description: 'Agreed to annual on Nova + Prakash.' },
    ],
  },
  {
    id: 7206,
    caseNo: 'CASE-7206',
    contactName: 'Trinity Marketing',
    email: 'fernandoufg@gmail.com',
    country: 'BR',
    stage: 'Lost',
    assignedTo: 'Alex Rivera',
    status: 'churned',
    products: 'Forecast API',
    planAmount: 14900,
    currency: 'usd',
    trialDay: 14,
    totalDays: 14,
    daysRemaining: 0,
    trialStart: '2026-05-08T18:26:00Z',
    trialEnd: '2026-05-22T18:26:00Z',
    apiCalls: 31358,
    callsToday: 0,
    firstCall: '2026-05-08T19:00:00Z',
    lastCall: '2026-05-22T07:00:00Z',
    apiBreakdown: [
      { api_name: 'Realtime API', total_calls: 27149 },
      { api_name: 'Forecast API', total_calls: 4209 },
    ],
    activation: 'hot',
    followUpDate: null,
    aiSuggestion: 'Churned but was a hot lead (31k calls). Already re-trialing Vision API. Focus win-back on the new trial.',
    activities: [
      { type: 'email', subject: 'FUP#3 trialling Clarification', date: '2026-05-22T08:00:00Z', by: 'Alex Rivera' },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────
// 4. WIN-BACK (cancelling / churned paying customers)
// ─────────────────────────────────────────────────────────────────────────
export const winbackCases: WinbackCase[] = [
  {
    id: 6301,
    caseNo: 'CASE-6301',
    contactName: 'Harman Batish',
    email: 'harmanbatish1@gmail.com',
    phone: '+91 98111 22334',
    country: 'IN',
    stage: 'Offer Made',
    assignedTo: 'Alex Rivera',
    hadProduct: 'Document AI',
    mrrLost: 999900,
    currency: 'inr',
    daysSinceCancel: 3,
    cancelDate: '2026-06-01T07:18:00Z',
    cancelReason: 'Cost during build phase',
    aiSuggestion: 'Win-back: high-value (₹9,999/mo), 1,136 calls before cancel. Offer extension + discount, ask what went wrong.',
    activities: [
      { type: 'call', subject: 'FUP#1 Subscription Cancelled', outcome: 'reached', date: '2026-06-01T09:00:00Z', by: 'Alex Rivera', description: 'Said pricing is heavy while still developing. Open to a discount.' },
      { type: 'email', subject: 'FUP#2 Win-back offer', date: '2026-06-02T10:00:00Z', by: 'Alex Rivera' },
    ],
  },
  {
    id: 6302,
    caseNo: 'CASE-6302',
    contactName: 'Sreekanth Reddy',
    email: 'sreekanthy4@gmail.com',
    country: 'IN',
    stage: 'At Risk',
    assignedTo: null,
    hadProduct: 'Enrichment API',
    mrrLost: 368400,
    currency: 'inr',
    daysSinceCancel: 1,
    cancelDate: '2026-06-03T06:00:00Z',
    cancelReason: 'Unknown',
    aiSuggestion: 'Just cancelled (1d) after 3+ years and ₹1.46L paid. Highest-priority save. Assign an owner and call today.',
    activities: [],
  },
  {
    id: 6303,
    caseNo: 'CASE-6303',
    contactName: 'Moritz Unseld',
    email: 'moritz@serimon.com',
    country: 'DE',
    stage: 'Contacted',
    assignedTo: 'Priya Shah',
    hadProduct: 'Enrichment API',
    mrrLost: 29400,
    currency: 'usd',
    daysSinceCancel: 6,
    cancelReason: 'Switched stack',
    cancelDate: '2026-05-29T09:00:00Z',
    aiSuggestion: 'Churned 6d ago ($294/mo). Sent a win-back email. Follow up once before the window closes.',
    activities: [
      { type: 'email', subject: 'We would love you back', date: '2026-05-30T10:00:00Z', by: 'Priya Shah' },
    ],
  },
  {
    id: 6304,
    caseNo: 'CASE-6304',
    contactName: 'Jing Sun',
    email: 'grapeverify@gmail.com',
    country: 'SG',
    stage: 'Gone',
    assignedTo: 'Priya Shah',
    hadProduct: 'Realtime API',
    mrrLost: 4900,
    currency: 'usd',
    daysSinceCancel: 13,
    cancelReason: 'No response',
    cancelDate: '2026-05-22T09:00:00Z',
    aiSuggestion: 'Churned 13d ago, no response to 2 attempts. Mark gone and drop from active win-back.',
    activities: [
      { type: 'email', subject: 'Win-back #1', outcome: 'no_response', date: '2026-05-23T10:00:00Z', by: 'Priya Shah' },
      { type: 'email', subject: 'Win-back #2', outcome: 'no_response', date: '2026-05-28T10:00:00Z', by: 'Priya Shah' },
    ],
  },
];

export const REP_OPTIONS = REPS;
