import "server-only";
import { freeSlots, nextOpenDays } from "../core/availability";
import type { z } from "zod";
import { absMin, addDays, fmtDate, fmtMoney, fmtWhen } from "../core/time";
import { qrSvg } from "./share";
import type { recordForm } from "./ops/clinic";
import { reschedule, setStatus, withoutAppt } from "./booking";
import { one } from "./db";
import { openOffer } from "./offers";
import { HttpError, openWorkspace } from "./rpc";
import { loadBusy, loadPatient, loadProviders, loadServices, logEvent, nowWall, type ApptRow, type Workspace } from "./workspace";

export interface ManageView {
  clinic: { name: string; phone: string; address: string; brand: string; policy: string; slug: string; locale: string };
  appt: {
    code: string; status: string; day: string; startMin: number; service: string; provider: string; price: string; when: string; canChange: boolean;
  };
  queue: { token: number; now: number | null; ahead: number; inRoom: boolean } | null;
  bill: { number: string; items: { name: string; qty: number; price: string }[]; discount: string; tax: string; total: string; paid: string; due: number; dueText: string; upi: { qr: string; link: string; sample: boolean } | null } | null;
  record: { diagnosis: string; complaint: string; advice: string; tests: string; meds: { name: string; dose: string; when: string; days: string }[]; followUp: string; day: string; footer: string; doctor: string; degrees: string; regNo: string } | null;
  days: { date: string; slots: { min: number; providerId: string }[] }[];
  today: string;
}

const fmtWhenDay = (d: string, locale: string) => fmtDate(d, locale, { weekday: "long", day: "numeric", month: "long" });

/** Pays the clinic directly. Until it adds its UPI ID, a clearly marked sample that pays nobody. */
async function upiFor(ws: Workspace, number: string, due: number): Promise<{ qr: string; link: string; sample: boolean }> {
  const upi = ws.cfg.site.upiId;
  if (!upi) return { qr: await qrSvg("Sample QR. No payment is taken."), link: "", sample: true };
  const link = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(ws.cfg.clinicName)}&am=${due}&cu=INR&tn=${encodeURIComponent(number)}`;
  return { qr: await qrSvg(link), link, sample: false };
}

async function find(token: string): Promise<{ ws: Workspace; a: ApptRow }> {
  const a = /^[A-Za-z0-9_-]{20,40}$/.test(token) ? await one<ApptRow>("SELECT * FROM appointments WHERE token = $1", [token]) : null;
  if (!a) throw new HttpError(404, "This link is no longer valid.");
  const ws = await openWorkspace(a.ws);
  // the demo may have been refreshed while opening it
  const still = await one<ApptRow>("SELECT * FROM appointments WHERE token = $1", [token]);
  if (!still) throw new HttpError(404, "This link is no longer valid.");
  return { a: still, ws };
}

export async function viewByToken(token: string): Promise<ManageView> {
  const { ws, a } = await find(token);
  const now = nowWall(ws);
  const [services, providers, busy] = await Promise.all([
    loadServices(ws.slug), loadProviders(ws.slug), loadBusy(ws.slug, now.date, 21),
  ]);
  const service = services.find((s) => s.id === a.service_id);
  const open = withoutAppt(busy, a);
  const money = (n: number) => fmtMoney(n, ws.cfg.currency, ws.cfg.locale);
  const [rec, inv, line] = await Promise.all([
    one<{ data: z.infer<typeof recordForm>; day: string; provider_id: string }>("SELECT data, day, provider_id FROM records WHERE ws = $1 AND appt_id = $2", [ws.slug, a.id]),
    one<{ number: string; items: { name: string; qty: number; price: number }[]; discount: number; tax: number; total: number; paid: number }>("SELECT * FROM invoices WHERE ws = $1 AND appt_id = $2 AND void = FALSE", [ws.slug, a.id]),
    a.status === "arrived" && a.day === now.date ? one<{ token_no: number | null; room_at: number; now_no: number | null; ahead: number }>(
      `SELECT me.token_no, me.room_at,
         (SELECT MAX(x.token_no) FROM appointments x WHERE x.ws = me.ws AND x.day = me.day AND x.provider_id = me.provider_id AND x.status = 'arrived' AND x.room_at > 0) AS now_no,
         (SELECT COUNT(*)::int FROM appointments x WHERE x.ws = me.ws AND x.day = me.day AND x.provider_id = me.provider_id AND x.status = 'arrived' AND x.room_at = 0 AND x.token_no < me.token_no) AS ahead
       FROM appointments me WHERE me.ws = $1 AND me.id = $2`, [ws.slug, a.id]) : Promise.resolve(null),
  ]);
  const due = inv ? inv.total - inv.paid : 0;
  const canChange = ["booked", "confirmed"].includes(a.status) && absMin({ date: a.day, min: a.start_min }) > absMin(now);
  const days =
    canChange && service
      ? nextOpenDays({ cfg: ws.cfg, service, providers, busy: open, now }, now.date, 8, 20).map((d) => ({
          date: d,
          slots: freeSlots({ cfg: ws.cfg, service, providers, busy: open, date: d, now }).filter((s) => !(d === a.day && s.min === a.start_min)),
        }))
      : [];
  return {
    clinic: {
      name: ws.cfg.clinicName, phone: ws.cfg.phone, address: `${ws.cfg.address}, ${ws.cfg.city}`, brand: ws.cfg.brand,
      policy: ws.cfg.cancellationPolicy, slug: ws.slug, locale: ws.cfg.locale,
    },
    appt: {
      code: a.code, status: a.status, day: a.day, startMin: a.start_min, service: service?.name ?? "Visit",
      provider: providers.find((p) => p.id === a.provider_id)?.name ?? "", price: service?.priceLabel ?? "",
      when: fmtWhen(a.day, a.start_min, now.date, ws.cfg.locale), canChange,
    },
    queue: line?.token_no ? { token: line.token_no, now: line.now_no, ahead: line.ahead, inRoom: Number(line.room_at) > 0 } : null,
    bill: inv
      ? {
          number: inv.number, items: inv.items.map((x) => ({ name: x.name, qty: x.qty, price: money(x.qty * x.price) })),
          discount: inv.discount ? money(inv.discount) : "", tax: inv.tax ? money(inv.tax) : "", total: money(inv.total), paid: money(inv.paid), due, dueText: money(due),
          upi: due > 0 && ws.cfg.region === "in" ? await upiFor(ws, inv.number, due) : null,
        }
      : null,
    record: rec
      ? {
          complaint: rec.data.complaint, diagnosis: rec.data.diagnosis, advice: rec.data.advice, tests: rec.data.tests, meds: rec.data.meds, day: rec.day, footer: ws.cfg.site.rxFooter, followUp: rec.data.followUpDays ? fmtWhenDay(addDays(rec.day, rec.data.followUpDays), ws.cfg.locale) : "",
          doctor: providers.find((p) => p.id === rec.provider_id)?.name ?? ws.cfg.site.doctorName,
          degrees: providers.find((p) => p.id === rec.provider_id)?.name === ws.cfg.site.doctorName ? ws.cfg.site.degrees : "", regNo: ws.cfg.site.regNo,
        }
      : null,
    days,
    today: now.date,
  };
}

export interface ManageInput {
  action: "confirm" | "cancel" | "move";
  date?: string;
  min?: number;
  providerId?: string;
}

export async function actByToken(token: string, input: ManageInput): Promise<ManageView> {
  const { ws, a } = await find(token);
  const patient = await loadPatient(ws.slug, a.patient_id);
  const name = patient?.name ?? "Patient";
  if (absMin({ date: a.day, min: a.start_min }) <= absMin(nowWall(ws))) throw new HttpError(409, "This visit has already started. Please call us.");
  if (input.action === "confirm") {
    if (a.status === "booked") {
      await setStatus(ws, a.id, "confirmed");
      await logEvent(ws, "confirmed", `${name} confirmed from their link`);
    }
  } else if (input.action === "cancel") {
    const row = await setStatus(ws, a.id, "cancelled");
    await logEvent(ws, "cancelled", `${name} cancelled from their link`, { amount: a.price });
    await openOffer(ws, row);
  } else {
    if (!input.date || input.min === undefined || !input.providerId) throw new HttpError(400, "Choose a new time first.");
    const [services, providers] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug)]);
    const service = services.find((s) => s.id === a.service_id);
    if (input.date > addDays(nowWall(ws).date, 45)) throw new HttpError(400, "We can book up to 45 days ahead.");
    if (!service) throw new HttpError(409, "This treatment can't be moved online. Please call us.");
    await reschedule(ws, providers, service, a.id, { date: input.date, min: input.min, providerId: input.providerId });
    await logEvent(ws, "moved", `${name} moved their visit from their link`);
    await openOffer(ws, a);
  }
  return viewByToken(token);
}
