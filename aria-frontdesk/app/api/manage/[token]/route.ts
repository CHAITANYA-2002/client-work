import { z } from "zod";
import { actByToken, viewByToken } from "@/lib/server/manage";
import { guardRate, HttpError, readJson, respondWith } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

const form = z.object({
  action: z.enum(["confirm", "cancel", "move"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  min: z.number().int().min(0).max(1439).optional(),
  providerId: z.string().max(40).optional(),
});

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  return respondWith(async () => {
    const params = await ctx.params;
    await guardRate("manage-view", 400);
    return viewByToken(params.token);
  });
}

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  return respondWith(async () => {
    const params = await ctx.params;
    await guardRate("manage", 60);
    const parsed = form.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Please check your choice and try again.");
    return actByToken(params.token, parsed.data);
  });
}
