import { getSession } from "@/lib/server/auth";
import { deskOps } from "@/lib/server/ops/desk";
import { settingsOps } from "@/lib/server/ops/settings";
import { HttpError, openWorkspace, readJson, respondWith, runOp, touch } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

const OPS = { ...deskOps, ...settingsOps };
const READS = new Set([
  "boot", "today", "inbox", "thread", "calendar", "slots", "patients", "patient", "waitlist", "automations", "report", "unanswered", "tryAria",
]);

export async function POST(req: Request, ctx: { params: Promise<{ op: string }> }) {
  return respondWith(async () => {
    const params = await ctx.params;
    const session = await getSession();
    if (!session) throw new HttpError(401, "Please sign in again.");
    const o = Object.hasOwn(OPS, params.op) ? OPS[params.op] : undefined;
    if (o?.roles && !o.roles.includes(session.role)) throw new HttpError(403, "Your role can't do this.");
    const body = await readJson(req);
    const ws = await openWorkspace(session.ws);
    const out = await runOp(o, { ws, session }, body);
    if (!READS.has(params.op)) await touch(ws.slug);
    return out;
  });
}
