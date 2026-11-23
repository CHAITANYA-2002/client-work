import "server-only";
import { freeSlots, nextOpenDays } from "../core/availability";
import { absMin, addDays, fmtWhen } from "../core/time";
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
  days: { date: string; slots: { min: number; providerId: string }[] }[];
  today: string;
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
