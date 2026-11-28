/** Shared domain types. No server or browser imports here. */

import type { SiteProfile } from "./site";

/** English, Hinglish (Roman), Hindi (Devanagari) */
export type Lang = "en" | "hi" | "dv";
export type Region = "us" | "in";
export type Vertical = "medspa" | "dental" | "skin";
export type Channel = "web" | "sms" | "whatsapp" | "instagram" | "phone";
export type Role = "owner" | "frontdesk" | "provider";

export type ApptStatus = "booked" | "confirmed" | "arrived" | "completed" | "no_show" | "cancelled";

export type ApptSource =
  | "chat"
  | "online"
  | "staff"
  | "cancellation_fill"
  | "winback"
  | "recall"
  | "missed_call";

/** Clinic wall-clock moment: a local date plus minutes from midnight. */
export interface Wall {
  date: string;
  min: number;
}

export type Range = [number, number];
export type WeekHours = Record<number, Range[]>;

export interface Service {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  durationMin: number;
  price: number;
  priceLabel: string;
  providerIds: string[];
  blurb: string;
  downtime: string;
  recallDays: number | null;
  active: boolean;
  /** Hindi name and description */
  dv?: { name: string; blurb: string };
}

export interface Provider {
  id: string;
  name: string;
  short: string;
  title: string;
  color: string;
  hours: WeekHours | null;
  active: boolean;
}

export interface Faq {
  id: string;
  question: string;
  keywords: string[];
  answer: string;
  answerDv?: string;
}

export type AutomationKey =
  | "reminder24"
  | "reminder2"
  | "callConfirm"
  | "fill"
  | "missedCall"
  | "winback"
  | "recall"
  | "review";

export interface ClinicConfig {
  clinicName: string;
  shortName: string;
  tagline: string;
  vertical: Vertical;
  region: Region;
  agentName: string;
  phone: string;
  emergencyPhone: string;
  address: string;
  city: string;
  tz: string;
  locale: string;
  currency: string;
  hours: WeekHours;
  closedDates: string[];
  cancellationPolicy: string;
  paymentInfo: string;
  offer: string;
  offerPct: number;
  parking: string;
  brand: string;
  hinglish: boolean;
  messaging: "sms" | "whatsapp";
  aiEnabled: boolean;
  automations: Record<AutomationKey, boolean>;
  /** No-show rate before Aria, 0–100, entered by the owner. */
  baselineNoShow: number;
  faqs: Faq[];
  site: SiteProfile;
}

export interface PatientLite {
  id: string;
  name: string;
  phone: string;
  email: string;
  optedOut: boolean;
}

export interface ApptLite {
  id: string;
  code: string;
  serviceId: string;
  providerId: string;
  date: string;
  startMin: number;
  endMin: number;
  status: ApptStatus;
}

/** key `${providerId}|${date}` to busy ranges */
export type Busy = Record<string, Range[]>;

export interface Draft {
  serviceId?: string;
  providerId?: string;
  date?: string;
  min?: number;
  window?: Range;
  name?: string;
  contact?: string;
}

export type Ask =
  | "service"
  | "date"
  | "time"
  | "name"
  | "contact"
  | "confirm"
  | "change"
  | "code"
  | "which"
  | "cancel_confirm"
  | "handoff_contact"
  | "offer"
  | "reminder"
  | "waitlist"
  | "review"
  | "nudge";

export interface AgentState {
  lang: Lang;
  mode: "idle" | "book" | "reschedule";
  ask: Ask | null;
  draft: Draft;
  /** appointment being changed, cancelled or confirmed */
  apptId?: string;
  /** freed slot currently offered to this person */
  offerId?: string;
  /** how the conversation started, kept for attribution */
  source?: ApptSource;
  afterCode?: "cancel" | "reschedule" | "info" | "late";
  /** joining the waitlist for this treatment once we know who they are */
  waitlistFor?: { serviceId: string; date?: string };
  /** asked for the waitlist before saying which treatment */
  wantsWaitlist?: boolean;
  lastFullDate?: string;
  fails: number;
  handedOff?: boolean;
}

export type Action =
  | { type: "book"; serviceId: string; providerId: string; date: string; min: number; name: string; contact: string }
  | { type: "reschedule"; apptId: string; providerId: string; date: string; min: number }
  | { type: "cancel"; apptId: string }
  | { type: "confirm"; apptId: string }
  | { type: "late"; apptId: string; text: string }
  | { type: "handoff"; reason: string; urgent: boolean }
  | { type: "waitlist"; serviceId: string; date?: string; contact?: string; name?: string }
  | { type: "offer"; offerId: string; accept: boolean }
  | { type: "identify"; name?: string; contact?: string }
  | { type: "optout" }
  | { type: "optin" }
  | { type: "rating"; score: number; text: string }
  | { type: "unanswered"; text: string };

export interface Trace {
  intent: string;
  understood: string[];
}

export interface AgentReply {
  messages: string[];
  quick: string[];
  state: AgentState;
  actions: Action[];
  trace: Trace;
}
