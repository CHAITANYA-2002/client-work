"use client";

import { Copy, Download } from "lucide-react";
import { desk, usePoll } from "@/lib/client";
import { Loading, LoadError, useToast } from "../../ui";
import { useDesk } from "../DeskShell";

interface Links {
  list: { via: string; title: string; where: string; url: string; qr: string }[];
  got: { via: string; label: string; n: number; total: number }[];
}

/** One link per place patients find the clinic, so every booking says where it came from. */
export function LinksTab() {
  const d = useDesk();
  const toast = useToast();
  const { data, error, refresh } = usePoll<Links>(() => desk<Links>("links"), 20000);
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const most = Math.max(1, ...data.got.map((g) => g.n));
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    } catch {
      toast("Copy didn't work. Select the link and copy it.", true);
    }
  };
  const save = (svg: string, via: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    a.download = `${d.slug}-${via}-qr.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <ul className="grid gap-4 sm:grid-cols-2">
        {data.list.map((l) => (
          <li key={l.via} className="sheet flex flex-col p-4">
            <p className="font-semibold">{l.title}</p>
            <p className="mt-0.5 text-sm text-pencil">{l.where}</p>
            {/* the server draws this QR itself from the clinic's own link */}
            <div className="mx-auto my-3 w-36" dangerouslySetInnerHTML={{ __html: l.qr }} />
            <p className="break-all rounded-md bg-mist px-2 py-1.5 text-xs">{l.url}</p>
            <div className="mt-3 flex gap-2">
              <button className="btn-line min-h-[34px] flex-1 px-2 py-1" onClick={() => copy(l.url)}><Copy className="h-4 w-4" /> Copy</button>
              <button className="btn-line min-h-[34px] flex-1 px-2 py-1" onClick={() => save(l.qr, l.via)}><Download className="h-4 w-4" /> QR</button>
            </div>
          </li>
        ))}
      </ul>
      <section className="sheet self-start px-5 py-4">
        <h2 className="font-semibold">Where bookings came from, 30 days</h2>
        {data.got.length === 0 ? <p className="py-6 text-center text-sm text-pencil">No bookings yet.</p> : (
          <ul className="mt-3 space-y-2.5 text-sm">
            {data.got.map((g) => (
              <li key={g.via}>
                <p className="flex justify-between gap-3"><span>{g.label}</span><span className="font-semibold tabular-nums">{g.n}, {d.money(g.total ?? 0)}</span></p>
                <div className="mt-1 h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-plum" style={{ width: `${(g.n / most) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-xs text-pencil">Someone who finds you on Google Maps, taps the link and books with Aria shows up here as Google Maps.</p>
      </section>
    </div>
  );
}
