import "server-only";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { Role } from "../core/types";

/**
 * Demo unless told otherwise on a laptop. With a real database attached it must be
 * switched on explicitly, so a missing variable can never open up a live clinic.
 */
export const DEMO_MODE = process.env.DEMO_MODE === "1" || (process.env.DEMO_MODE === undefined && !process.env.DATABASE_URL);
const COOKIE = "aria_session";
const MAX_AGE = 60 * 60 * 12;

export interface Session {
  ws: string;
  staffId: string;
  name: string;
  role: Role;
  providerId: string | null;
  exp: number;
}

const g = globalThis as unknown as { __ariaSecret?: string };

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production" && process.env.VERCEL) {
    throw new Error("SESSION_SECRET is not configured");
  }
  // laptop demo: a fresh secret per server start
  g.__ariaSecret ??= randomBytes(32).toString("hex");
  return g.__ariaSecret;
}

const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function encodeSession(s: Session): string {
  const body = Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function decodeSession(raw: string | undefined): Session | null {
  if (!raw) return null;
  const [body, mac] = raw.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Session;
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  return decodeSession((await cookies()).get(COOKIE)?.value);
}

export async function setSession(s: Omit<Session, "exp">): Promise<void> {
  (await cookies()).set(COOKIE, encodeSession({ ...s, exp: Date.now() + MAX_AGE * 1000 }), {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(process.env.VERCEL),
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

/* ---------------- studio lock ---------------- */

const STUDIO_COOKIE = "aria_studio";

/** On a public address the studio lists prospects by name, so it can be locked with STUDIO_PIN. */
export async function studioOpen(): Promise<boolean> {
  const pin = process.env.STUDIO_PIN;
  if (!pin) return true;
  return (await cookies()).get(STUDIO_COOKIE)?.value === sign(`studio:${pin}`);
}

export async function unlockStudio(pin: string): Promise<boolean> {
  const want = process.env.STUDIO_PIN ?? "";
  const a = Buffer.from(sign(`pin:${pin}`));
  const b = Buffer.from(sign(`pin:${want}`));
  if (!want || !timingSafeEqual(a, b)) return false;
  (await cookies()).set(STUDIO_COOKIE, sign(`studio:${want}`), { httpOnly: true, sameSite: "lax", secure: Boolean(process.env.VERCEL), path: "/", maxAge: 60 * 60 * 24 * 30 });
  return true;
}

export function hashPin(pin: string): string {
  const salt = randomBytes(12).toString("hex");
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}

export function checkPin(pin: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const got = scryptSync(pin, salt, 32);
  const want = Buffer.from(hash, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

/* ---------------- tiny in-memory rate limit ---------------- */

const hits = new Map<string, { n: number; reset: number }>();

export function limited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    hits.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  hits.set(key, { ...h, n: h.n + 1 });
  return h.n + 1 > max;
}
