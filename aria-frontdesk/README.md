# Aria, the AI front desk for clinics

Aria answers patients day and night, in Hindi or English, by chat or by voice. She books them into a real calendar, phones anyone who hasn't confirmed, refills cancelled slots, brings old enquiries back and reminds people to turn up. The clinic gets one place to run the day: queue and tokens, visit notes and prescriptions, bills and UPI, day book, stock, and its own patient website with results and reviews.

Version 3 adds calls, the clinic's daily operations and the new patient site. Version 2 was the booking system. Version 1 was a static page.

## Show it to a client

Live: https://aria-frontdesk.vercel.app

On a laptop, double-click `START-DEMO.bat`, or:

```bash
npm install
npm run build
npm run start     # http://localhost:5440/studio
```

1. In the **studio**, make a demo in the client's own name (clinic, city, colour, dental / med spa / skin, India or USA). It takes a few seconds.
2. Press **Present**. Patient on the left, clinic desk on the right, the story across the top.
3. Follow the 9 steps. **Their phone** shows a QR so the client can book from their own mobile.

Each demo opens on a working day at 10:05 AM whatever the real time is, and refreshes itself after 8 idle hours. **Start fresh** resets it any time.

## What is in it

| Address | Who it is for |
| --- | --- |
| `/` | Sales page with a live savings calculator |
| `/studio` | You: create and present client demos |
| `/c/<clinic>` | Patients: big picture buttons ("what's bothering you?"), talk or chat with Aria, book, doctor, results, reviews. Hindi or English |
| `/c/<clinic>?via=google` | The same, counted as coming from Google Maps (also `instagram`, `whatsapp`, `qr`) |
| `/m/<token>` | Patients: confirm, move or cancel; token in the queue, bill with UPI QR, prescription, print |
| `/q/<clinic>` | The waiting room TV: tokens only, read out loud |
| `/phone/<clinic>` | You: any patient's phone (texts or WhatsApp, voice call) |
| `/desk` | The clinic: Today, Queue, Inbox, Calendar, Calls, Patients, Billing, Stock, Website, Waitlist, Automations, Reports, Settings |

Three roles: owner (everything), front desk (no money reports, website or clinic settings; sees prescriptions but not the doctor's private findings), clinician (own day, own patients' notes; no billing).

## How it is built

```
lib/core      time, availability, types        pure, no I/O
lib/agent     nlu, brain, phrases (EN, Hinglish, Hindi script)   pure: text in, reply + requested actions out
lib/packs     med spa, dental, skin: services, team, FAQs, $ and ₹ prices
lib/server    database, booking, messaging, calls, voice (phone line), offers, automations, reports, auth
lib/server/ops  desk, clinic (queue, notes, bills, stock), website (calls, profile, results, reviews), public, demo
app/api       thin routes: desk (staff), pub (patients), demo (studio), manage, voice, img, export, cron
```

- **The brain cannot book.** It asks for an action; `lib/server/booking.ts` decides. A slot is held by one row per 15-minute cell with a primary key, so a double booking is impossible even with two simultaneous requests.
- **Every row carries `ws`** (workspace), one per clinic or client demo.
- **Database:** PGlite on disk (`.data/`) with no setup; Neon Postgres when `DATABASE_URL` is set. Same SQL.
- **Demo clock:** each workspace has its own time offset, so reminders and offers can be shown in seconds.

```bash
npm test          # brain and system tests (real Postgres in memory)
npm run typecheck
```

## Before a real clinic uses it

The demo is complete; these parts are simulated or not built, on purpose:

1. **Message delivery.** SMS, WhatsApp and Instagram messages land in the app, not on real phones. Connect a provider in `sendOutbound` (`lib/server/messaging.ts`) and add an incoming webhook that calls `handleInbound`. India needs an approved WhatsApp Business sender and templates.
2. **Understanding.** Aria uses a rule-based engine: fast, free, offline, predictable, English + Hinglish + common Hindi. Open-ended questions go to a person. For wider understanding put a language model in front of `lib/agent/nlu.ts` and keep the same actions.
3. **Phone calls.** Website calls and the demo's calls run in the browser's speech, free. A real phone line is wired for Twilio (`lib/server/voice.ts`, `/api/voice/<clinic>`): set the `TWILIO_*` values and point the number's voice webhook there. It costs per minute, and Indian numbers need a local provider such as Exotel for best reach. A demo never rings a number that isn't in `TWILIO_ALLOWED_TO`.
4. **Results and reviews.** The sample ones are marked Sample. Indian medical council rules limit how doctors may advertise, including patient testimonials and before/after photos: get the patient's written consent and check the rules before publishing real ones.
5. **Payments.** The UPI QR pays the clinic's UPI ID directly; Aria never holds money. The desk records cash, UPI and card by hand. There is no payment gateway.
6. **Live accounts.** Staff accounts, PIN changes and creating a clinic without sample data are not built. With `DEMO_MODE=0` the demo PIN is refused, so no one can sign in until that exists.
7. **Compliance.** Consent (STOP/START), quiet hours and role limits are in. HIPAA / DPDP agreements, audit export and data-retention rules are not.

## Environment

See [.env.example](.env.example). `DEMO_MODE` must be set to `1` explicitly once `DATABASE_URL` is set. Set `STUDIO_PIN` on a public address: the ready-made clinics stay open to everyone, client demos and creating new ones need the PIN.
