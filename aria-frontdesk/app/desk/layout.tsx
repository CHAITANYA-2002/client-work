import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DeskShell } from "@/components/desk/DeskShell";
import { getSession } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Front desk" };

export default async function DeskLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSession())) redirect("/login");
  return <DeskShell>{children}</DeskShell>;
}
