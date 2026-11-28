import { answerCall, callLang, endCall, getCall, missCall, openCall } from "@/lib/server/calls";
import { handleInbound } from "@/lib/server/conversation";
import { findOrCreatePatient } from "@/lib/server/booking";
import { convForPatient, getConv, listMessages } from "@/lib/server/messaging";
import { openWorkspace, origin } from "@/lib/server/rpc";
import { twiml, validSignature, voiceReady } from "@/lib/server/voice";

export const dynamic = "force-dynamic";

const reply = (body: string) => new Response(body, { headers: { "Content-Type": "text/xml; charset=utf-8" } });

/** A live phone line talks to Aria here, one sentence at a time. */
export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  if (!voiceReady()) return new Response("Not found", { status: 404 });
  const { slug } = await ctx.params;
  const here = new URL(req.url);
  const publicUrl = `${await origin()}${here.pathname}${here.search}`;
  const form = Object.fromEntries(new URLSearchParams(await req.text()));
  if (!validSignature(publicUrl, form, req.headers.get("x-twilio-signature"))) return new Response("Forbidden", { status: 403 });

  const ws = await openWorkspace(slug);
  const lang = callLang(ws);
  const known = here.searchParams.get("call");
  let call = known ? await getCall(slug, known) : null;

  // the line reports that a call it placed has finished
  if (here.searchParams.get("status")) {
    if (call) await (call.status === "ringing" ? missCall(ws, call) : endCall(ws, call));
    return reply("<Response/>");
  }

  if (!call) {
    const patient = await findOrCreatePatient(ws, { name: `Caller ${(form.From ?? "").slice(-4) || "0000"}`, contact: form.From ?? "", source: "phone" });
    const id = await openCall(ws, { direction: "in", purpose: "enquiry", via: "phone", status: "ringing", patientId: patient.id });
    call = await getCall(slug, id);
  }
  if (!call) return new Response("Not found", { status: 404 });
  const action = `${await origin()}/api/voice/${slug}?call=${call.id}`;

  if (call.status === "ringing") {
    const conv = await answerCall(ws, call);
    const said = conv ? (await listMessages(slug, conv.id)).slice(-1).map((m) => m.body) : [];
    return reply(twiml(said, lang, action, false));
  }
  if (call.status !== "active" || !call.conv_id) return reply("<Response><Hangup/></Response>");

  const heard = (form.SpeechResult ?? "").trim();
  if (!heard) {
    if (here.searchParams.get("quiet")) {
      await endCall(ws, call);
      return reply(twiml([lang === "dv" ? "आवाज़ नहीं आ रही। हम आपको मैसेज कर देंगे। धन्यवाद।" : "I can't hear you. We'll send you a message. Goodbye."], lang, action, true));
    }
    return reply(twiml([lang === "dv" ? "जी, बताइए।" : "I'm listening."], lang, action, false));
  }
  const conv = (await getConv(slug, call.conv_id)) ?? (await convForPatient(ws, call.patient_id ?? "", "phone"));
  const before = (await listMessages(slug, conv.id)).length;
  await handleInbound(ws, conv, heard);
  const said = (await listMessages(slug, conv.id)).slice(before).filter((m) => m.author === "aria");
  const bye = said.some((m) => m.meta.trace?.intent === "thanks" || m.meta.trace?.intent === "confirmed");
  if (bye) await endCall(ws, call);
  return reply(twiml(said.map((m) => m.body), lang, action, bye));
}
