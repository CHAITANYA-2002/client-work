import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClinicSite } from "@/components/site/ClinicSite";
import { viaOf } from "@/lib/core/site";
import { publicClinic } from "@/lib/server/ops/public";
import { HttpError, openWorkspace } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  try {
    return await publicClinic(await openWorkspace(slug));
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await load((await params).slug);
  return { title: c ? c.clinicName : "Clinic not found", description: c?.tagline };
}

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ chat?: string; talk?: string; via?: string; utm_source?: string }> }) {
  const c = await load((await params).slug);
  if (!c) notFound();
  const s = await searchParams;
  const start = s.talk === "call" ? "call" : s.talk === "chat" || s.chat === "1" ? "chat" : null;
  return <ClinicSite c={c} start={start} via={viaOf(s.via ?? s.utm_source)} />;
}
