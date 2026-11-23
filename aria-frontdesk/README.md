# Aria, the AI front desk for clinics

Aria answers patients day and night, books them into a real calendar, refills cancelled slots, brings old enquiries back and reminds people to turn up. The clinic's team gets a desk to see everything and step in.

Version 2 is a working system with a database. Version 1 was a static page.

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
3. Follow the 8 steps. **Their phone** shows a QR so the client can book from their own mobile.

Each demo opens on a working day at 10:05 AM whatever the real time is, and refreshes itself after 8 idle hours. **Start fresh** resets it any time.

## What is in it

| Address | Who it is for |
| --- | --- |
| `/` | Sales page with a live savings calculator |
| `/studio` | You: create and present client demos |
| `/c/<clinic>` | Patients: clinic site, chat with Aria, online booking |
| `/m/<token>` | Patients: confirm, move or cancel one booking |
| `/phone/<clinic>` | You: any patient's phone (texts or WhatsApp, voice call) |
| `/desk` | The clinic: Today, Inbox, Calendar, Patients, Waitlist, Automations, Reports, Settings |

Three roles: owner (everything), front desk (no money reports or clinic settings), clinician (own day and calendar).

## How it is built

```
lib/core      time, availability, types        pure, no I/O
lib/agent     nlu, brain, phrases (EN + Hinglish)   pure: text in, reply + requested actions out
lib/packs     med spa, dental, skin: services, team, FAQs, $ and ₹ prices
lib/server    database, booking, messaging, offers, automations, reports, auth
app/api       thin routes: desk (staff), pub (patients), demo (studio), manage, export, cron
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
3. **Phone calls** use the browser's speech. A live line needs a telephony provider.
4. **Live accounts.** Staff accounts, PIN changes and creating a clinic without sample data are not built. With `DEMO_MODE=0` the demo PIN is refused, so no one can sign in until that exists.
5. **Compliance.** Consent (STOP/START), quiet hours and role limits are in. HIPAA / DPDP agreements, audit export and data-retention rules are not.

## Environment

See [.env.example](.env.example). `DEMO_MODE` must be set to `1` explicitly once `DATABASE_URL` is set. Set `STUDIO_PIN` on a public address: the ready-made clinics stay open to everyone, client demos and creating new ones need the PIN.
