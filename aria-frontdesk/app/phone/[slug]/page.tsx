import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FullPhone } from "@/components/phone/FullPhone";
import { DEMO_MODE } from "@/lib/server/auth";
import { publicClinic } from "@/lib/server/ops/public";
import { HttpError, openWorkspace } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Patient phone" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  if (!DEMO_MODE) notFound();
  try {
    return <FullPhone c={await publicClinic(await openWorkspace((await params).slug))} />;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
}
