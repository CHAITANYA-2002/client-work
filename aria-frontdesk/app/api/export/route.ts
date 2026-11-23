import { NextResponse } from "next/server";
import { fmtMin } from "@/lib/core/time";
import { getSession } from "@/lib/server/auth";
import { q, type Row } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/** Quote every cell, and defuse anything a spreadsheet would run as a formula. */
function cell(v: unknown): string {
  const s = String(v ?? "");
  const risky = /^[=+\-@\t\r]/.test(s) && !/^\+?[\d\s()-]+$/.test(s);
  return `"${(risky ? `'${s}` : s).replace(/"/g, '""')}"`;
}

async function appointmentRows(ws: string): Promise<Row[]> {
  const rows = await q<Row>(
    `SELECT a.code, a.day, a.start_min, p.name AS patient, p.phone, v.data->>'name' AS treatment, r.data->>'name' AS provider,
       a.status, a.source, a.price
     FROM appointments a JOIN patients p ON p.ws = a.ws AND p.id = a.patient_id
     LEFT JOIN services v ON v.ws = a.ws AND v.id = a.service_id
     LEFT JOIN providers r ON r.ws = a.ws AND r.id = a.provider_id
     WHERE a.ws = $1 ORDER BY a.day DESC, a.start_min`,
    [ws]
  );
  return rows.map(({ code, day, start_min, ...rest }) => ({ code, day, time: fmtMin(Number(start_min)), ...rest }));
}

export async function GET(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ success: false, error: "Please sign in again." }, { status: 401 });
  if (s.role !== "owner") return NextResponse.json({ success: false, error: "Only the owner can export." }, { status: 403 });
  const kind = new URL(req.url).searchParams.get("kind") === "patients" ? "patients" : "appointments";
  const rows =
    kind === "patients"
      ? await q<Row>("SELECT name, phone, email, status, source, notes FROM patients WHERE ws = $1 ORDER BY name", [s.ws])
      : await appointmentRows(s.ws);
  const cols = rows[0] ? Object.keys(rows[0]) : ["empty"];
  const csv = `﻿${[cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n")}`;
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="${kind}.csv"` },
  });
}
