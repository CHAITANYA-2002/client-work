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
