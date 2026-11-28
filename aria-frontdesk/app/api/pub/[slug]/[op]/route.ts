import { publicOps } from "@/lib/server/ops/public";
import { guardRate, HttpError, openWorkspace, readJson, respondWith, runOp } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

const LIMITS: Record<string, number> = { chatSend: 40, book: 12, phoneSend: 60, missedCall: 10, phoneCall: 20, webCall: 10, webCallSay: 40, phoneSay: 60 };

export async function POST(req: Request, ctx: { params: Promise<{ slug: string; op: string }> }) {
  return respondWith(async () => {
    const params = await ctx.params;
    const o = Object.hasOwn(publicOps, params.op) ? publicOps[params.op] : undefined;
    if (!o) throw new HttpError(404, "Unknown action.");
    await guardRate(`pub:${params.op}`, LIMITS[params.op] ?? 240);
    const body = await readJson(req);
    const ws = await openWorkspace(params.slug);
    return runOp(o, { ws }, body);
  });
}
