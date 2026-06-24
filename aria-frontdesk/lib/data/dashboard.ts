/**
 * Dummy analytics for the owner dashboard. Numbers are tuned to be realistic
 * for a single-location med spa with ~$3k average client value.
 */

export const KPIS = {
  revenueRecovered: { value: 38450, deltaPct: 22, sub: "vs. last month" },
  cancellationsFilled: { value: 19, dollars: 11600, sub: "slots saved this month" },
  noShowsPrevented: { value: 27, dollars: 14200, sub: "via confirm sequences" },
  leadsRevived: { value: 41, dollars: 12650, sub: "dormant leads re-booked" },
  afterHoursBookings: { value: 63, pct: 48, sub: "of bookings outside hours" },
  responseTime: { value: "11 sec", human: "8 hrs", sub: "avg first reply" },
};

export const REVENUE_SERIES = [
  { day: "Jun 1", recovered: 980, baseline: 0 },
  { day: "Jun 3", recovered: 1450, baseline: 0 },
  { day: "Jun 5", recovered: 2100, baseline: 0 },
  { day: "Jun 7", recovered: 1750, baseline: 0 },
  { day: "Jun 9", recovered: 2600, baseline: 0 },
  { day: "Jun 11", recovered: 2980, baseline: 0 },
  { day: "Jun 13", recovered: 3550, baseline: 0 },
  { day: "Jun 15", recovered: 3120, baseline: 0 },
  { day: "Jun 17", recovered: 4180, baseline: 0 },
  { day: "Jun 19", recovered: 3890, baseline: 0 },
  { day: "Jun 21", recovered: 4720, baseline: 0 },
  { day: "Jun 23", recovered: 5130, baseline: 0 },
];

export const CHANNEL_DATA = [
  { channel: "Web chat", bookings: 58 },
  { channel: "SMS", bookings: 44 },
  { channel: "Instagram", bookings: 31 },
  { channel: "Google", bookings: 22 },
  { channel: "Phone (AI)", bookings: 17 },
];

export const FUNNEL = [
  { stage: "Dormant leads", count: 480, note: "imported from CRM" },
  { stage: "Contacted by Aria", count: 312, note: "auto-outreach" },
  { stage: "Replied / engaged", count: 168, note: "2-way conversation" },
  { stage: "Booked", count: 74, note: "appointment set" },
  { stage: "Showed up", count: 61, note: "confirmed attendance" },
];

export type Source = "Filled cancellation" | "After-hours" | "Revived lead" | "New booking";

export const TODAY_SCHEDULE: {
  time: string;
  patient: string;
  treatment: string;
  provider: string;
  value: number;
  source: Source;
}[] = [
  { time: "9:00 AM", patient: "Hannah W.", treatment: "Botox", provider: "Nurse Sofia", value: 420, source: "After-hours" },
  { time: "10:30 AM", patient: "Priya N.", treatment: "HydraFacial", provider: "Mia L.", value: 199, source: "New booking" },
  { time: "11:15 AM", patient: "Jordan M.", treatment: "Lip Filler", provider: "Dr. Carter", value: 650, source: "Revived lead" },
  { time: "1:00 PM", patient: "Alicia R.", treatment: "Microneedling", provider: "Nurse Sofia", value: 450, source: "New booking" },
  { time: "2:00 PM", patient: "Sam T.", treatment: "HydraFacial", provider: "Mia L.", value: 199, source: "Filled cancellation" },
  { time: "3:30 PM", patient: "Dev P.", treatment: "Laser — Full Legs", provider: "Mia L.", value: 320, source: "Filled cancellation" },
  { time: "5:30 PM", patient: "Camila S.", treatment: "Chemical Peel", provider: "Mia L.", value: 175, source: "After-hours" },
];

export const CONVERSATIONS: {
  name: string;
  channel: "Web chat" | "SMS" | "Instagram";
  intent: string;
  status: "Booked" | "Awaiting reply" | "No-show saved" | "Revived";
  snippet: string;
  value: number;
  when: string;
}[] = [
  { name: "Jordan M.", channel: "SMS", intent: "Cancellation fill", status: "Booked", snippet: "Yes, hold the 2pm for me!", value: 199, when: "4m ago" },
  { name: "Mia K.", channel: "Instagram", intent: "Dead-lead revival", status: "Revived", snippet: "Omg yes I've been meaning to come back", value: 650, when: "26m ago" },
  { name: "Hannah W.", channel: "Web chat", intent: "New booking", status: "Booked", snippet: "Booked Botox for Tuesday 9am", value: 420, when: "1h ago" },
  { name: "Tara B.", channel: "SMS", intent: "No-show prevention", status: "No-show saved", snippet: "Reschedule? — moved to Fri 3pm", value: 450, when: "2h ago" },
  { name: "Olivia D.", channel: "Web chat", intent: "Pricing question", status: "Awaiting reply", snippet: "Sent financing options, awaiting reply", value: 0, when: "3h ago" },
  { name: "Sofia G.", channel: "Instagram", intent: "New booking", status: "Booked", snippet: "Lip filler consult Thursday", value: 0, when: "5h ago" },
];

export const CAMPAIGNS: {
  name: string;
  status: "Active";
  audience: string;
  sent: number;
  booked: number;
  revenue: number;
}[] = [
  { name: "Dead-lead win-back (90+ days)", status: "Active", audience: "480 dormant leads", sent: 312, booked: 41, revenue: 12650 },
  { name: "Cancellation auto-fill", status: "Active", audience: "Waitlist + recent inquiries", sent: 86, booked: 19, revenue: 11600 },
  { name: "No-show prevention (confirm 24h/2h)", status: "Active", audience: "All upcoming appts", sent: 240, booked: 27, revenue: 14200 },
  { name: "Recall — “time for your touch-up”", status: "Active", audience: "Botox clients @ 90 days", sent: 64, booked: 23, revenue: 8280 },
];

export const TESTIMONIAL = {
  quote:
    "Aria booked 41 patients we'd written off and filled cancellations we used to just eat. It paid for itself in the first week — and it never calls in sick.",
  author: "Dr. Elise Carter",
  role: "Medical Director, Lumière Aesthetics",
  avatar: "/avatars/carter.svg",
};

/* ---------------- Week calendar ---------------- */

export type Provider = "Dr. Carter" | "Nurse Sofia" | "Mia L.";

export const PROVIDERS: Record<Provider, { avatar: string; tint: string }> = {
  "Dr. Carter": { avatar: "/avatars/carter.svg", tint: "text-plum" },
  "Nurse Sofia": { avatar: "/avatars/sofia.svg", tint: "text-sage" },
  "Mia L.": { avatar: "/avatars/mia.svg", tint: "text-champagne-dark" },
};

/** Mon–Sat of the demo week (June 2026). `today` flags the live column. */
export const WEEK_DAYS: { dow: string; date: number; today?: boolean }[] = [
  { dow: "Mon", date: 22 },
  { dow: "Tue", date: 23 },
  { dow: "Wed", date: 24, today: true },
  { dow: "Thu", date: 25 },
  { dow: "Fri", date: 26 },
  { dow: "Sat", date: 27 },
];

/** 9 AM – 5 PM clinic hours, in 24h for placement. */
export const WEEK_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];

export const hourLabel = (h: number) =>
  h === 12 ? "12 PM" : h < 12 ? `${h} AM` : `${h - 12} PM`;

/** "aria" = a slot Aria recovered/created · "standard" = walk-in/return · "open" = Aria actively filling it. */
export type ApptKind = "aria" | "standard" | "open";

export interface WeekAppt {
  day: number; // 0 = Mon … 5 = Sat
  hour: number; // 24h, matches WEEK_HOURS
  kind: ApptKind;
  patient?: string;
  treatment?: string;
  provider?: Provider;
  source?: Source;
  value?: number;
}

export const WEEK_CALENDAR: WeekAppt[] = [
  // Mon 22
  { day: 0, hour: 9, kind: "standard", patient: "Hannah W.", treatment: "Botox", provider: "Dr. Carter", source: "New booking", value: 420 },
  { day: 0, hour: 11, kind: "aria", patient: "Priya N.", treatment: "HydraFacial", provider: "Mia L.", source: "Revived lead", value: 199 },
  { day: 0, hour: 14, kind: "standard", patient: "Alicia R.", treatment: "Microneedling", provider: "Nurse Sofia", source: "New booking", value: 450 },
  { day: 0, hour: 16, kind: "aria", patient: "Camila S.", treatment: "Chemical Peel", provider: "Mia L.", source: "After-hours", value: 175 },
  // Tue 23
  { day: 1, hour: 10, kind: "aria", patient: "Jordan M.", treatment: "Lip Filler", provider: "Dr. Carter", source: "Revived lead", value: 650 },
  { day: 1, hour: 12, kind: "aria", patient: "Sam T.", treatment: "HydraFacial", provider: "Mia L.", source: "Filled cancellation", value: 199 },
  { day: 1, hour: 15, kind: "standard", patient: "Olivia D.", treatment: "Laser — Legs", provider: "Nurse Sofia", source: "New booking", value: 320 },
  // Wed 24 (today)
  { day: 2, hour: 9, kind: "aria", patient: "Sofia G.", treatment: "Botox", provider: "Dr. Carter", source: "After-hours", value: 420 },
  { day: 2, hour: 10, kind: "standard", patient: "Dev P.", treatment: "HydraFacial", provider: "Mia L.", source: "New booking", value: 199 },
  { day: 2, hour: 11, kind: "aria", patient: "Tara B.", treatment: "Microneedling", provider: "Nurse Sofia", source: "Filled cancellation", value: 450 },
  { day: 2, hour: 13, kind: "open" },
  { day: 2, hour: 14, kind: "aria", patient: "Mia K.", treatment: "Lip Filler", provider: "Dr. Carter", source: "Revived lead", value: 650 },
  { day: 2, hour: 16, kind: "standard", patient: "Nina R.", treatment: "Chemical Peel", provider: "Mia L.", source: "New booking", value: 175 },
  // Thu 25
  { day: 3, hour: 9, kind: "standard", patient: "Grace L.", treatment: "Botox", provider: "Dr. Carter", source: "New booking", value: 420 },
  { day: 3, hour: 11, kind: "open" },
  { day: 3, hour: 13, kind: "aria", patient: "Ava M.", treatment: "HydraFacial", provider: "Mia L.", source: "Filled cancellation", value: 199 },
  { day: 3, hour: 15, kind: "aria", patient: "Ruby S.", treatment: "Microneedling", provider: "Nurse Sofia", source: "Revived lead", value: 450 },
  // Fri 26
  { day: 4, hour: 10, kind: "aria", patient: "Leah K.", treatment: "Lip Filler", provider: "Dr. Carter", source: "After-hours", value: 650 },
  { day: 4, hour: 12, kind: "standard", patient: "Zoe T.", treatment: "HydraFacial", provider: "Mia L.", source: "New booking", value: 199 },
  { day: 4, hour: 14, kind: "aria", patient: "Iris W.", treatment: "Laser — Legs", provider: "Nurse Sofia", source: "Filled cancellation", value: 320 },
  { day: 4, hour: 16, kind: "aria", patient: "Maya D.", treatment: "Chemical Peel", provider: "Mia L.", source: "Revived lead", value: 175 },
  // Sat 27
  { day: 5, hour: 9, kind: "standard", patient: "Ella B.", treatment: "Botox", provider: "Dr. Carter", source: "New booking", value: 420 },
  { day: 5, hour: 11, kind: "aria", patient: "Nora F.", treatment: "HydraFacial", provider: "Mia L.", source: "Revived lead", value: 199 },
  { day: 5, hour: 13, kind: "open" },
  { day: 5, hour: 14, kind: "aria", patient: "Sara P.", treatment: "Microneedling", provider: "Nurse Sofia", source: "After-hours", value: 450 },
];
