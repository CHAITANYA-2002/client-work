import "server-only";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z, type ZodType } from "zod";
import type { Role } from "../core/types";
import { DEMO_MODE, limited, type Session } from "./auth";
import { BookingError } from "./booking";
import { one, q } from "./db";
import { ensurePresets, resetWorkspace } from "./seed";
import { loadWorkspace, type Workspace } from "./workspace";

const IDLE_RESET_MS = 8 * 3_600_000;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function origin(): Promise<string> {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const h = await headers();
  // forwarded headers are only trustworthy behind Vercel's proxy
  const host = (process.env.VERCEL ? h.get("x-forwarded-host") : null) ?? h.get("host") ?? "localhost";
  const proto = process.env.VERCEL ? "https" : (host.startsWith("localhost") || /^\d/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  if (!process.env.VERCEL) return "local";
  return h.get("x-forwarded-for")?.split(",")[0].trim() ?? h.get("x-real-ip") ?? "local";
}

/** Load a clinic. A demo nobody has touched for eight hours starts fresh. */
export async function openWorkspace(slug: string): Promise<Workspace> {
  await ensurePresets();
  const ws = await loadWorkspace(slug);
  if (!ws) throw new HttpError(404, "This clinic doesn't exist.");
  const idle = Date.now() - ws.lastActive;
  if (DEMO_MODE && idle > 60_000) {
    const won = await one("UPDATE workspaces SET last_active = $2 WHERE slug = $1 AND last_active = $3 RETURNING slug", [slug, Date.now(), ws.lastActive]);
    if (won && idle > IDLE_RESET_MS) {
      await resetWorkspace(slug);
      const fresh = await loadWorkspace(slug);
      if (fresh) return { ...fresh, origin: await origin() };
    }
  }
  return { ...ws, origin: await origin() };
}

export interface DeskCtx {
  ws: Workspace;
  session: Session;
}

export interface Op<C> {
  input: ZodType;
  roles?: Role[];
  run: (ctx: C, input: never) => Promise<unknown>;
}

export function op<S extends ZodType, C>(input: S, run: (ctx: C, input: z.infer<S>) => Promise<unknown>, roles?: Role[]): Op<C> {
  return { input, roles, run: run as Op<C>["run"] };
}

export const none = z.object({});

export async function readJson(req: Request): Promise<unknown> {
  if ((req.headers.get("content-type") ?? "").split(";")[0].trim() !== "application/json") throw new HttpError(415, "Send JSON.");
  const text = await req.text();
  if (text.length > 400_000) throw new HttpError(413, "That is too much data at once.");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "That request could not be read.");
  }
}

export async function runOp<C>(o: Op<C> | undefined, ctx: C, body: unknown): Promise<unknown> {
  if (!o) throw new HttpError(404, "Unknown action.");
  const parsed = o.input.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new HttpError(400, first ? `${first.path.join(".") || "Input"}: ${first.message}` : "Please check the form.");
  }
  return o.run(ctx, parsed.data as never);
}

export async function guardRate(key: string, max: number, windowMs = 60_000): Promise<void> {
  if (limited(`${key}:${await clientIp()}`, max, windowMs)) throw new HttpError(429, "Too many requests. Wait a minute and try again.");
}

/** One place that turns results and failures into responses. */
export async function respondWith(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const data = await fn();
    return NextResponse.json({ success: true, data: data ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ success: false, error: e.message }, { status: e.status });
    if (e instanceof BookingError) return NextResponse.json({ success: false, error: e.message, reason: e.reason }, { status: 409 });
    console.error("[aria]", e);
    return NextResponse.json({ success: false, error: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
}

export async function touch(slug: string): Promise<void> {
  await q("UPDATE workspaces SET last_active = $2 WHERE slug = $1", [slug, Date.now()]);
}
