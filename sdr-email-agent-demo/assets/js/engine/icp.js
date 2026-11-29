// ICP fit scoring: a transparent, explainable score out of 100.

const EXEC = /\b(vp|vice president|chief|coo|ceo|cro|founder|owner|partner)\b/i;
const SENIOR = /\b(head|director)\b/i;
const MID = /\b(manager|lead|principal|staff)\b/i;
const ROLE = /\b(rev ?ops|revenue|operations|ops|coo)\b/i;
const CAMPAIGN_VERTICALS = new Set(["PE", "Recruiting", "CRE"]);
const STRONG_TRIGGERS = new Set(["funding", "crm_switch", "referral"]);

export function scoreICP(prospect) {
  const reasons = [];
  let score = 0;
  const add = (points, label) => {
    score += points;
    reasons.push({ points, label });
  };

  const size = Number(prospect.size) || 0;
  if (prospect.vertical === "SaaS") add(25, "SaaS, core ICP vertical");
  else if (CAMPAIGN_VERTICALS.has(prospect.vertical)) add(20, `${prospect.vertical} campaign ICP`);
  else add(5, "Outside target verticals");

  if (size >= 150 && size <= 300) add(25, `${size} employees, sweet spot (150-300)`);
  else if (size >= 100 && size <= 400) add(20, `${size} employees, core band (100-400)`);
  else if ((size >= 50 && size < 100) || (size > 400 && size <= 800)) add(12, `${size} employees, adjacent band`);
  else add(0, `${size || "unknown"} employees, outside the band`);

  const title = prospect.title || "";
  if (EXEC.test(title)) add(20, `${title}, executive buyer`);
  else if (SENIOR.test(title)) add(16, `${title}, decision maker`);
  else if (MID.test(title)) add(12, `${title}, team owner`);
  else add(4, `${title || "Unknown title"}, individual contributor`);

  if (ROLE.test(title) || CAMPAIGN_VERTICALS.has(prospect.vertical)) add(20, "Role owns the problem");
  else add(0, "Different department, likely not the buyer");
  const t = prospect.trigger;
  if (t && t.detail) add(STRONG_TRIGGERS.has(t.type) ? 10 : 7, STRONG_TRIGGERS.has(t.type) ? "Strong trigger event" : "Trigger event");

  return { score: Math.min(100, score), reasons };
}
