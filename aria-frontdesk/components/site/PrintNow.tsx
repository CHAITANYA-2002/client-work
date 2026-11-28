"use client";

import { useEffect } from "react";

/** Opens the print dialog once the page is drawn, and offers it again on screen. */
export function PrintNow() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);
  return <button onClick={() => window.print()} className="btn-line mt-10 print:hidden">Print</button>;
}
