import { one } from "@/lib/server/db";
import { loadWorkspace } from "@/lib/server/workspace";

export const dynamic = "force-dynamic";

/** Photos the clinic uploaded: the doctor, and published before/after pairs. */
export async function GET(req: Request, ctx: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await ctx.params;
  const which = new URL(req.url).searchParams.get("w") === "after" ? "after_img" : "before_img";
  const data =
    id === "doctor"
      ? (await loadWorkspace(slug))?.cfg.site.photo
      : (await one<{ img: string }>(`SELECT ${which} AS img FROM cases WHERE ws = $1 AND id = $2 AND published`, [slug, id]))?.img;
  const m = data?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), { headers: { "Content-Type": m[1], "Cache-Control": id === "doctor" ? "public, max-age=60" : "private, no-cache", "X-Content-Type-Options": "nosniff" } });
}
