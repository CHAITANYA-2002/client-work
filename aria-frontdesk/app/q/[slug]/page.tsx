import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QueueBoard } from "@/components/site/QueueBoard";
import { HttpError, openWorkspace } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Token board" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const ws = await openWorkspace(slug);
    return <QueueBoard slug={slug} clinic={ws.cfg.clinicName} brand={ws.cfg.brand} hinglish={ws.cfg.hinglish} />;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
}
