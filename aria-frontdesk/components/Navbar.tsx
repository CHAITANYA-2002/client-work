"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home" },
  { href: "/demo", label: "Live Demo" },
  { href: "/dashboard", label: "Owner Dashboard" },
];

export function Navbar() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/80 backdrop-blur-md">
      <nav className="container-x flex h-16 items-center justify-between">
        <Link href="/" aria-label="Aria home">
          <Logo />
        </Link>
        <div className="hidden items-center gap-1 md:flex">
          {links.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-plum text-cream"
                    : "text-ink/70 hover:bg-ivory hover:text-plum"
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </div>
        <Link href="/demo" className="btn-gold hidden sm:inline-flex">
          Try the agent
        </Link>
      </nav>
    </header>
  );
}
