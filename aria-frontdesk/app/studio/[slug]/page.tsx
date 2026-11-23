import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { StudioRoom } from "@/components/studio/StudioRoom";
import { isPreset } from "@/lib/packs";
import { DEMO_MODE, studioOpen } from "@/lib/server/auth";
import { publicClinic } from "@/lib/server/ops/public";
import { HttpError, openWorkspace } from "@/lib/server/rpc";
import { qrSvg, shareBase } from "@/lib/server/share";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Demo studio" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  if (!DEMO_MODE) notFound();
  const { slug } = await params;
  if (!isPreset(slug) && !(await studioOpen())) redirect("/studio");
  try {
    const c = await publicClinic(await openWorkspace(slug));
    const url = `${await shareBase()}/c/${slug}?chat=1`;
    return <StudioRoom c={c} shareUrl={url} qr={await qrSvg(url)} />;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
}
