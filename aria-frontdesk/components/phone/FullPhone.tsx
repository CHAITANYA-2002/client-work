"use client";

import { useState } from "react";
import type { PublicClinic } from "@/lib/server/ops/public";
import { PhoneSim } from "./PhoneSim";

export function FullPhone({ c }: { c: PublicClinic }) {
  const [person, setPerson] = useState<string | null>(null);
  return (
    <main className="mx-auto h-[100dvh] max-w-md">
      <PhoneSim c={c} person={person} onPerson={setPerson} frame={false} />
    </main>
  );
}
