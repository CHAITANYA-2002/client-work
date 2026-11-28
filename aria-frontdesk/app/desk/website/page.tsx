"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { DoctorTab } from "@/components/desk/website/Doctor";
import { LinksTab } from "@/components/desk/website/Links";
import { ResultsTab, type CaseRow } from "@/components/desk/website/Results";
import { ReviewsTab, type ReviewRow } from "@/components/desk/website/Reviews";
import { cx, Loading, LoadError } from "@/components/ui";
import { desk, usePoll } from "@/lib/client";
import type { SiteProfile } from "@/lib/core/site";

const TABS = [["links", "Links and QR"], ["doctor", "Doctor and payments"], ["results", "Results"], ["reviews", "Reviews"]] as const;
type Tab = (typeof TABS)[number][0];

export default function WebsitePage() {
  const d = useDesk();
  const [tab, setTab] = useState<Tab>("links");
  const { data, error, refresh } = usePoll<{ site: SiteProfile; cases: CaseRow[]; reviews: ReviewRow[] }>(() => desk("site"), 600_000);
  const saved = async () => {
    await refresh();
    await d.refreshBoot();
  };
  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h1 className="font-display text-3xl font-medium">Website</h1>
          <p className="mt-1 text-pencil">What patients see before they book, and the links that bring them in.</p>
        </div>
        <a className="btn-line" href={`/c/${d.slug}`} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Open the website</a>
      </div>
      <div className="thin-scroll mt-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className={cx("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold", tab === k ? "border-plum text-ink" : "border-transparent text-pencil hover:text-ink")}>{l}</button>)}
      </div>
      {tab === "links" ? <LinksTab /> : !data ? (error ? <LoadError error={error} retry={refresh} /> : <Loading />) : (
        <>
          {tab === "doctor" && <DoctorTab site={data.site} onSaved={saved} />}
          {tab === "results" && <ResultsTab cases={data.cases} onSaved={saved} />}
          {tab === "reviews" && <ReviewsTab reviews={data.reviews} onSaved={saved} />}
        </>
      )}
    </div>
  );
}
