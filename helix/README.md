# Helix

A revenue dashboard for subscription businesses. It shows what you earn each month, what changed, which customer was
behind it, and who to call before they leave.

Live: https://chaitanya-2002.github.io/client-work/helix/

![The Helix overview](docs/assets/overview.jpg)

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test
npm run build
```

## Screens

| Screen | What it answers |
| --- | --- |
| Overview | Five key figures, the revenue line, this month's changes, plans, biggest customers and urgent renewals |
| Movements | Who joined, came back, paid more, paid less or left in any month. Exports to CSV. |
| Customers | Who pays what. Each customer has their own history and notes. Exports to CSV. |
| Renewals | Who renews in the next 60 days, and who needs a call first. Every worry is a stated fact. |
| Retention | Of the people who joined in a quarter, how many still paid 3, 6, 9 and 12 months later |
| Forecast | Where revenue is in a year at the usual pace, and at a different one |
| Import | Paste or choose a CSV to run every page on real data |

Press **Ctrl+K** (or ⌘K) to jump to any page or customer. Light and dark mode are both built in.

## Your own data

One row for each change: `date,customer,plan,monthly`. Use `0` when someone leaves. The file is read in the browser,
kept in that browser's storage, and not sent anywhere. Imported data has no renewal dates, so Renewals stays empty.

## How the figures are worked out

- `src/lib/book.ts` turns changes into months, customers and joining groups.
- `src/lib/metrics.ts` works out the key figures. Rates use finished months only.
- `src/lib/due.ts` lists renewals. A late payment, a 20% fall in usage or 45 quiet days counts as a worry.
- `src/lib/whatif.ts` takes the pace of the last six finished months and rolls it forward. Rates are held at 15% a month.
- `src/lib/sample.ts` makes the sample data. The company and every shop in it are made up.

There is no backend and no chart library: the charts are in `src/ui/charts.tsx`. The font is Hanken Grotesk, under the
SIL Open Font License.
