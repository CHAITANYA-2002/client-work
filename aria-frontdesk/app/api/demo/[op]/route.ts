import { clearSession } from "@/lib/server/auth";
import { demoOps } from "@/lib/server/ops/demo";
import { readJson, respondWith, runOp } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ op: string }> }) {
  return respondWith(async () => {
    const params = await ctx.params;
    const body = await readJson(req);
    if (params.op === "logout") {
      await clearSession();
      return null;
    }
    return runOp(Object.hasOwn(demoOps, params.op) ? demoOps[params.op] : undefined, null, body);
  });
}
