# Handoff

Last updated 25 December 2026.

| Folder | Product | Where it runs | Deploy |
| --- | --- | --- | --- |
| `revantis/` | Revantis, revenue passbook | GitHub Pages `/revantis/` | push to `main` |
| `healthcare-bi/` | Equipora, equipment operations | GitHub Pages `/healthcare/` | push to `main` |
| `finance-email-agent-demo/` | Larkfield Finance, lender email agent | GitHub Pages | push to `main` |
| `sdr-email-agent-demo/` | FlowOps, the original simulation | GitHub Pages | push to `main` |
| `aria-frontdesk/` | Aria, clinic front desk | Vercel `aria-frontdesk` | `npx vercel deploy --prod` in the folder |
| `canteen-os/` | Rasoi, canteen system | Vercel `canteen-os-demo` | `npx vercel deploy --prod` in the folder |

- The old `/helix/` and `/mahina/` addresses send visitors to `/revantis/`.
- `clinic-booking/` and `finsight-360/` are separate git repositories that sit in this folder. Do not add them here.
- Use made-up names in sample data, and `.example` addresses. Check a new product name on the web before using it.
