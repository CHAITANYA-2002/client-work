import { getSession } from "@/lib/server/auth";
import { deskOps } from "@/lib/server/ops/desk";
import { clinicOps } from "@/lib/server/ops/clinic";
import { settingsOps } from "@/lib/server/ops/settings";
import { websiteOps } from "@/lib/server/ops/website";
import { guardRate, HttpError, openWorkspace, readJson, respondWith, runOp, touch } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

const OPS = { ...deskOps, ...settingsOps, ...clinicOps, ...websiteOps };
const READS = new Set([
  "boot", "today", "inbox", "thread", "calendar", "slots", "patients", "patient", "waitlist", "automations", "report", "unanswered", "tryAria",
  "queue", "record", "bills", "daybook", "stock", "calls", "callLines", "site", "links",
]);

export async function POST(req: Request, ctx: { params: Promise<{ op: string }> }) {
  return respondWith(async () => {
    const params = await ctx.params;
    const session = await getSession();
    if (!session) throw new HttpError(401, "Please sign in again.");
    const o = Object.hasOwn(OPS, params.op) ? OPS[params.op] : undefined;
    if (o?.roles && !o.roles.includes(session.role)) throw new HttpError(403, "Your role can't do this.");
    // the desk polls every few seconds; writes are what a script would hammer
    if (!READS.has(params.op)) await guardRate(`desk:${session.ws}`, 90);
    const body = await readJson(req);
    const ws = await openWorkspace(session.ws);
    const out = await runOp(o, { ws, session }, body);
    if (!READS.has(params.op)) await touch(ws.slug);
    return out;
  });
}
