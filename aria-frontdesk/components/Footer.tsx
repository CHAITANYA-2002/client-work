import Link from "next/link";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-ivory/60">
      <div className="container-x grid gap-8 py-12 md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted">
            The AI front desk for med spas, dental & aesthetic clinics. Books
            24/7, fills cancellations, revives dead leads, cuts no-shows.
          </p>
        </div>
        <div className="text-sm">
          <p className="eyebrow mb-3">Product</p>
          <ul className="space-y-2 text-ink/70">
            <li><Link href="/demo" className="hover:text-plum">Live agent demo</Link></li>
            <li><Link href="/dashboard" className="hover:text-plum">Owner dashboard</Link></li>
            <li><Link href="/#roi" className="hover:text-plum">ROI calculator</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="eyebrow mb-3">This is a demo</p>
          <p className="text-muted">
            All patients, conversations and analytics shown are fictional sample
            data for demonstration purposes only.
          </p>
        </div>
      </div>
      <div className="border-t border-line py-5 text-center text-xs text-muted">
        © {new Date().getFullYear()} Aria — AI Front Desk · Built as a product demo
      </div>
    </footer>
  );
}
