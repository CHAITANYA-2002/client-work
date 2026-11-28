import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Lang } from "../core/types";
import { DEMO_MODE } from "./auth";
import type { Workspace } from "./workspace";

/**
 * The bridge to a real phone line (Twilio Voice). Nothing here runs until the
 * three TWILIO_ values are set; without them calls happen in the browser.
 */
const SID = process.env.TWILIO_ACCOUNT_SID ?? "";
const TOKEN = process.env.TWILIO_AUTH_TOKEN ?? "";
const FROM = process.env.TWILIO_NUMBER ?? "";

export const voiceReady = (): boolean => Boolean(SID && TOKEN && FROM);

/** Only numbers that can exist: sample patients have impossible ones on purpose. */
export function dialable(phone: string): boolean {
  const d = phone.replace(/\D/g, "");
  if (/^(91)?[6-9]\d{9}$/.test(d) && (d.length === 10 || d.startsWith("91"))) return true;
  return /^1?[2-9]\d{2}[2-9]\d{6}$/.test(d) && !/^1?555/.test(d) && phone.trim().startsWith("+1");
}

/** Numbers a demo may ring, e.g. the presenter's own phone: TWILIO_ALLOWED_TO="98XXXXXXXX,97XXXXXXXX". */
const ALLOWED = (process.env.TWILIO_ALLOWED_TO ?? "").split(",").map((n) => n.replace(/\D/g, "").slice(-10)).filter((n) => n.length === 10);

export function canDial(phone: string, demo = DEMO_MODE): boolean {
  if (!voiceReady() || !dialable(phone)) return false;
  // anyone can type a number into a public demo, so a demo only rings the allowlist
  return !demo || ALLOWED.includes(phone.replace(/\D/g, "").slice(-10));
}

export async function placeCall(ws: Workspace, phone: string, callId: string): Promise<void> {
  const url = `${ws.origin ?? ""}/api/voice/${ws.slug}?call=${callId}`;
  const d = phone.replace(/\D/g, "");
  const to = phone.startsWith("+") ? `+${d}` : d.length === 10 ? `+91${d}` : `+${d}`;
  const body = new URLSearchParams({ To: to, From: FROM, Url: url, StatusCallback: `${url}&status=1`, Timeout: "30" });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID}/Calls.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${SID}:${TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) console.error("[aria voice] call not placed", res.status);
}

/** Twilio signs every request with the account token; anything else is refused. */
export function validSignature(url: string, params: Record<string, string>, signature: string | null, token = TOKEN): boolean {
  if (!token || !signature) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const want = Buffer.from(createHmac("sha1", token).update(data, "utf8").digest("base64"));
  const got = Buffer.from(signature);
  return want.length === got.length && timingSafeEqual(want, got);
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Codes and links read badly out loud; say what a person would. */
export function speakable(text: string, lang: Lang): string {
  return text
    .replace(/https?:\/\/\S+/g, lang === "dv" ? "जो मैंने आपको भेज दिया है" : "which I have sent you")
    .replace(/\b([A-Z]{3})-([A-Z0-9]{4,6})\b/g, (_, a: string, b: string) => `${a.split("").join(" ")}, ${b.split("").join(" ")}`)
    .replace(/\n+/g, ". ");
}

export function twiml(texts: string[], lang: Lang, action: string, hangup: boolean): string {
  const code = lang === "en" ? "en-IN" : "hi-IN";
  const voice = lang === "en" ? "Polly.Raveena" : "Polly.Aditi";
  const say = texts.map((t) => `<Say language="${code}" voice="${voice}">${xml(speakable(t, lang))}</Say>`).join("");
  return hangup
    ? `<?xml version="1.0" encoding="UTF-8"?><Response>${say}<Hangup/></Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response><Gather input="speech" language="${code}" speechTimeout="auto" action="${xml(action)}" method="POST">${say}</Gather><Redirect method="POST">${xml(action)}&amp;quiet=1</Redirect></Response>`;
}
