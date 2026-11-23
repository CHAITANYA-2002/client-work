"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Loading, Mark } from "@/components/ui";
import { call } from "@/lib/client";
import type { Role } from "@/lib/core/types";

interface StaffList {
  clinic: string;
  brand: string;
  demo: boolean;
  staff: { id: string; name: string; role: Role }[];
}

const SEES: Record<Role, string> = {
  owner: "Owner. Everything, with money and reports",
  frontdesk: "Front desk. Inbox, calendar and patients",
  provider: "Clinician. Own day and patients",
};

export default function LoginPage() {
  return <Suspense fallback={<Loading />}><Login /></Suspense>;
}

function Login() {
  const slug = useSearchParams().get("clinic") ?? "lumiere";
  const router = useRouter();
  const [data, setData] = useState<StaffList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call<StaffList>("/api/demo/staff", { slug }).then(setData).catch((e: Error) => setError(e.message));
  }, [slug]);

  const go = async (staffId: string) => {
    setBusy(true);
    setError(null);
    try {
      await call("/api/demo/login", { slug, staffId, pin: pin || undefined });
      router.push("/desk");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.");
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-plum-deep px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-7">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-plum text-brass"><Mark className="h-6 w-6" /></span>
        <h1 className="mt-4 font-display text-2xl font-medium">{data?.clinic ?? "Front desk"}</h1>
        <p className="text-pencil">{data?.demo === false ? "Choose your name and enter your PIN." : "Choose who to sign in as."}</p>
        {error && <p role="alert" className="mt-4 rounded-lg bg-lost-wash px-3 py-2 text-sm text-lost">{error}</p>}
        {!data && !error && <Loading />}
        <ul className="mt-5 space-y-2">
          {data?.staff.map((s) => (
            <li key={s.id}>
              <button disabled={busy} onClick={() => (data.demo ? go(s.id) : setWho(s.id))} aria-pressed={who === s.id} className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left hover:border-plum-soft hover:bg-plum-wash disabled:opacity-60 ${who === s.id ? "border-plum bg-plum-wash" : "border-line"}`}>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-plum text-sm font-semibold text-white">{s.name.replace("Dr. ", "").charAt(0)}</span>
                <span><span className="block font-semibold">{s.name}</span><span className="text-sm text-pencil">{SEES[s.role]}</span></span>
              </button>
            </li>
          ))}
        </ul>
        {who && data && !data.demo && (
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void go(who); }}>
            <input type="password" inputMode="numeric" autoFocus className="field" placeholder="PIN" aria-label="PIN" value={pin} onChange={(e) => setPin(e.target.value)} />
            <button className="btn-main" disabled={busy || !pin}>Sign in</button>
          </form>
        )}
        <p className="mt-5 text-sm"><Link className="text-plum underline" href="/studio">All demo clinics</Link></p>
      </div>
    </main>
  );
}
