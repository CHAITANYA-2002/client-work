import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StudioHome } from "@/components/studio/StudioHome";
import { DEMO_MODE } from "@/lib/server/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Demo studio" };

export default function Page() {
  if (!DEMO_MODE) notFound();
  return <StudioHome />;
}
