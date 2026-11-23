import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { DEMO_MODE } from "@/lib/server/auth";
import { tick } from "@/lib/server/automations";
import { q } from "@/lib/server/db";
import { origin } from "@/lib/server/rpc";
import { loadWorkspace } from "@/lib/server/workspace";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Keeps reminders and offers moving when nobody has the desk open. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (secret.length < 12 || got.length !== want.length || !timingSafeEqual(got, want)) {
    return NextResponse.json({ success: false, error: "Not allowed." }, { status: 401 });
  }
  // idle demos sleep; a live clinic never does
  const since = DEMO_MODE ? Date.now() - 8 * 3_600_000 : 0;
  const rows = await q<{ slug: string }>("SELECT slug FROM workspaces WHERE last_active > $1", [since]);
  let failed = 0;
  for (const r of rows) {
    try {
      const ws = await loadWorkspace(r.slug);
      if (ws) await tick({ ...ws, origin: await origin() }, true);
    } catch (e) {
      failed++;
      console.error("[aria cron]", r.slug, e);
    }
  }
  return NextResponse.json({ success: failed === 0, data: { ran: rows.length, failed } });
}
