# Mahina

Recurring revenue, kept like a bank passbook. *Mahina* (महीना) is Hindi for "month".

Most revenue dashboards show a line going up. A passbook shows why: the opening balance, each entry, the closing
balance. Any figure can be followed to the customer behind it.

Live: https://chaitanya-2002.github.io/client-work/mahina/

![The passbook page for December 2026](docs/assets/passbook.jpg)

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
| Passbook | What changed this month, and because of whom. Any month can be saved as CSV. |
| Customers | Who pays what. Each customer has their own entries and notes. |
| Renewals | Who renews in the next 60 days, and who needs a call first. Every worry is a stated fact. |
| Who stayed | Of the people who joined in a quarter, how many still paid 3, 6, 9 and 12 months later. |
| What if | Where the balance is in a year at the usual pace, and at a different one. |
| Your book | Paste or choose a CSV to print a passbook from real data. |

## Your own data

One row for each change: `date,customer,plan,monthly`. Use `0` when someone leaves. The file is read in the browser,
kept in that browser's storage, and not sent anywhere. An imported book has no renewal dates, so Renewals stays empty.

## How the figures are worked out

- `src/lib/book.ts` turns changes into entries, months and joining groups.
- `src/lib/due.ts` lists renewals. A late payment, a 20% fall in usage or 45 quiet days counts as a worry.
- `src/lib/whatif.ts` takes the pace of the last six finished months and rolls it forward. Rates are held at 15% a month.
- `src/lib/sample.ts` makes the sample book. The company and every shop in it are made up.

There is no backend and no chart library. Fonts are Hind and Sometype Mono, both under the SIL Open Font License.
