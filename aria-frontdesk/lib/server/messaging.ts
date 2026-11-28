import "server-only";
import { newState } from "../agent/brain";
import { viaOf } from "../core/site";
import type { AgentState, Channel, Lang } from "../core/types";
import { one, q } from "./db";
import { newId } from "./ids";
import { nowMs, type PatientRow, type Workspace } from "./workspace";

export interface ConvRow {
  id: string;
  patient_id: string | null;
  channel: Channel;
  visitor: string | null;
  state: AgentState;
  ai_on: boolean;
  status: "open" | "needs_human" | "booked" | "closed";
  reason: string;
  urgent: boolean;
  unread: number;
  campaign: string;
  created_at: number;
  last_at: number;
  busy_until: number;
  via: string;
}

export type Author = "patient" | "aria" | "staff" | "system";

export interface MsgRow {
  id: string;
  author: Author;
  body: string;
  meta: { quick?: string[]; trace?: { intent: string; understood: string[] }; staff?: string; card?: Record<string, string>; delivered?: string };
  created_at: number;
}

export async function addMessage(
  ws: Workspace,
  convId: string,
  author: Author,
  body: string,
  meta: MsgRow["meta"] = {},
  at = nowMs(ws)
): Promise<void> {
  await q(
    `WITH m AS (
       INSERT INTO messages (ws, conv_id, author, body, meta, created_at) VALUES ($1,$2,$3,$4,$5::jsonb,$6)
     )
     UPDATE conversations SET last_at = $6::bigint WHERE ws = $1 AND id = $2`,
    [ws.slug, convId, author, body, JSON.stringify(meta), at]
  );
}

export async function listMessages(ws: string, convId: string, limit = 400): Promise<MsgRow[]> {
  return q<MsgRow>(
    `SELECT * FROM (
       SELECT id::text AS id, author, body, meta, created_at, id AS ord FROM messages WHERE ws = $1 AND conv_id = $2 ORDER BY ord DESC LIMIT $3
     ) t ORDER BY ord`,
    [ws, convId, limit]
  );
}

export async function getConv(ws: string, id: string): Promise<ConvRow | null> {
  return one<ConvRow>("SELECT * FROM conversations WHERE ws = $1 AND id = $2", [ws, id]);
}

export async function convForVisitor(ws: Workspace, visitor: string, channel: Channel, create: boolean, opts: { lang?: Lang; via?: string } = {}): Promise<ConvRow | null> {
  const found = await one<ConvRow>("SELECT * FROM conversations WHERE ws = $1 AND visitor = $2", [ws.slug, visitor]);
  if (found || !create) return found;
  const rows = await q<ConvRow>(
    `INSERT INTO conversations (id, ws, channel, visitor, state, created_at, last_at, via) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$6,$7)
     ON CONFLICT (ws, visitor) WHERE visitor IS NOT NULL DO UPDATE SET visitor = EXCLUDED.visitor RETURNING *`,
    [newId("cv"), ws.slug, channel, visitor, JSON.stringify(newState(ws.cfg.hinglish ? opts.lang ?? "hi" : "en")), nowMs(ws), viaOf(opts.via)]
  );
  return rows[0];
}

/** The one thread we have with a patient on a given channel. */
export async function convForPatient(ws: Workspace, patientId: string, channel: Channel): Promise<ConvRow> {
  const found = await one<ConvRow>(
    "SELECT * FROM conversations WHERE ws = $1 AND patient_id = $2 AND channel = $3 ORDER BY last_at DESC LIMIT 1",
    [ws.slug, patientId, channel]
  );
  if (found) return found;
  const rows = await q<ConvRow>(
    `INSERT INTO conversations (id, ws, patient_id, channel, state, created_at, last_at) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$6) RETURNING *`,
    [newId("cv"), ws.slug, patientId, channel, JSON.stringify(newState(ws.cfg.hinglish ? "hi" : "en")), nowMs(ws)]
  );
  return rows[0];
}

const CLAIM_MS = 20_000;

/** Take the conversation for one message at a time, so two quick replies can't overwrite each other. */
export async function claimConv(ws: string, id: string): Promise<ConvRow | null> {
  for (let i = 0; i < 60; i++) {
    const now = Date.now();
    const row = await one<ConvRow>("UPDATE conversations SET busy_until = $3 WHERE ws = $1 AND id = $2 AND busy_until < $4 RETURNING *", [ws, id, now + CLAIM_MS, now]);
    if (row) return row;
    await new Promise((r) => setTimeout(r, 200));
  }
  return getConv(ws, id);
}

export async function releaseConv(ws: string, id: string): Promise<void> {
  await q("UPDATE conversations SET busy_until = 0 WHERE ws = $1 AND id = $2", [ws, id]);
}

const WAITING_ON_PATIENT = new Set(["service", "date", "time", "name", "contact", "confirm", "change", "offer", "cancel_confirm", "which", "reminder", "waitlist"]);
const FRESH_MS = 45 * 60_000;

/** Is the patient in the middle of answering something? Then a new question would steal their "yes". */
export function midQuestion(ws: Workspace, c: ConvRow): boolean {
  const pending = c.state.mode !== "idle" || (c.state.ask !== null && WAITING_ON_PATIENT.has(c.state.ask));
  return c.busy_until > Date.now() || (pending && nowMs(ws) - c.last_at < FRESH_MS);
}

/**
 * Send a message we started (reminder, offer, win-back).
 * Demo delivery: it lands in the patient's thread. A live clinic swaps this
 * one function for its SMS or WhatsApp provider.
 */
export async function sendOutbound(
  ws: Workspace,
  patient: PatientRow,
  body: string,
  opts: { campaign: string; quick?: string[]; state?: Partial<AgentState> }
): Promise<boolean> {
  if (patient.opted_out || !patient.phone) return false;
  const conv = await convForPatient(ws, patient.id, ws.cfg.messaging);
  // someone on the team is talking to them: do not talk over a person
  if (!conv.ai_on && opts.campaign !== "confirmation") return false;
  if (opts.state && midQuestion(ws, conv)) return false;
  const lang = conv.state.lang ?? "en";
  const state: AgentState | null = opts.state ? { ...newState(lang), ...opts.state } : null;
  await addMessage(ws, conv.id, "aria", body, { quick: opts.quick, delivered: ws.cfg.messaging });
  await q(
    `UPDATE conversations SET campaign = $3, status = CASE WHEN status = 'needs_human' THEN status WHEN $3 = 'confirmation' THEN 'booked' ELSE 'open' END,
       state = COALESCE($4::jsonb, state) WHERE ws = $1 AND id = $2`,
    [ws.slug, conv.id, opts.campaign, state ? JSON.stringify(state) : null]
  );
  await q("UPDATE patients SET last_outreach = $3 WHERE ws = $1 AND id = $2", [ws.slug, patient.id, nowMs(ws)]);
  return true;
}
