import type { ApptStatus, Channel } from "@/lib/core/types";

export interface DeskAppt {
  id: string;
  code: string;
  token: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  service_id: string;
  provider_id: string;
  day: string;
  start_min: number;
  end_min: number;
  status: ApptStatus;
  source: string;
  channel: string;
  by_aria: boolean;
  after_hours: boolean;
  price: number;
  note: string;
  created_at: number;
  rating: number | null;
  invoice_id?: string | null;
}

export interface DeskPatient {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: string;
  source: string;
  interest: string | null;
  notes: string;
  opted_out: boolean;
  created_at: number;
  visits?: number;
  spent?: number;
  next_day?: string | null;
}

export interface DeskConv {
  id: string;
  channel: Channel;
  status: "open" | "needs_human" | "booked" | "closed";
  reason: string;
  urgent: boolean;
  unread: number;
  ai_on: boolean;
  campaign: string;
  last_at: number;
  name: string | null;
  phone: string | null;
  last_body: string;
  last_author: string;
}

export interface DeskMessage {
  id: string;
  author: "patient" | "aria" | "staff" | "system";
  body: string;
  meta: { trace?: { intent: string; understood: string[] }; staff?: string; card?: Record<string, string> };
  created_at: number;
}

export interface QueueRow {
  id: string;
  code: string;
  token: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  service_id: string;
  provider_id: string;
  start_min: number;
  status: ApptStatus;
  token_no: number | null;
  checkin_at: number;
  room_at: number;
  price: number;
  has_record: boolean;
  invoice_id: string | null;
}

export interface Invoice {
  id: string;
  number: string;
  patient_id: string;
  patient_name?: string;
  appt_id: string | null;
  token?: string | null;
  day: string;
  items: { name: string; qty: number; price: number }[];
  discount: number;
  tax: number;
  total: number;
  paid: number;
  void: boolean;
}

export interface RecordData {
  complaint: string;
  findings: string;
  diagnosis: string;
  advice: string;
  meds: { name: string; dose: string; when: string; days: string }[];
  tests: string;
  followUpDays: number;
}
