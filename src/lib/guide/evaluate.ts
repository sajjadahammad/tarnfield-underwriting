import { field, money, parseMoney, type Decision, type Extraction, type Finding, type Tier } from "@/lib/types";
import type { Guide } from "./types";

export const normState = (s: unknown) => {
  const v = String(s ?? "").trim().toUpperCase();
  return NAMES[v] ?? v;
};
const NAMES: Record<string, string> = {
  OHIO: "OH", PENNSYLVANIA: "PA", MICHIGAN: "MI", INDIANA: "IN", ILLINOIS: "IL", WISCONSIN: "WI", MINNESOTA: "MN", IOWA: "IA", MISSOURI: "MO",
  KENTUCKY: "KY", TENNESSEE: "TN", "NORTH CAROLINA": "NC", GEORGIA: "GA", VIRGINIA: "VA", MARYLAND: "MD", "NEW YORK": "NY", "NEW JERSEY": "NJ",
  CONNECTICUT: "CT", MASSACHUSETTS: "MA", KANSAS: "KS", NEBRASKA: "NE", "SOUTH CAROLINA": "SC", ALABAMA: "AL", OKLAHOMA: "OK", COLORADO: "CO",
  TEXAS: "TX", FLORIDA: "FL", CALIFORNIA: "CA", LOUISIANA: "LA",
};

export function tierForTiv(tiv: number, g: Guide): Tier {
  const a = g.rules.authority;
  return tiv <= a.underwriterMax ? "underwriter" : tiv <= a.seniorMax ? "senior_underwriter" : "cuo";
}
export const nextTier = (t: Tier): Tier => (t === "underwriter" ? "senior_underwriter" : "cuo");

export function constructionClass(v: unknown, g: Guide) {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return null;
  // Longest alias first, so "masonry non-combustible" is not read as "non-combustible".
  const all = g.rules.construction.flatMap((c) => c.aliases.map((a) => ({ c, a }))).sort((x, y) => y.a.length - x.a.length);
  const isWord = (a: string) => new RegExp(`(^|[^a-z0-9])${a.replace(/[-/]/g, "\\$&")}($|[^a-z0-9])`).test(s);
  return all.find(({ a }) => isWord(a))?.c ?? null;
}
const isNo = (v: unknown) => /^(n|no|none|false|0)$/i.test(String(v ?? "").trim());

/** Every section the rules below decide, including those they pass without a finding. */
export const ruledSections = ({ rules: r }: Guide) => [r.states.sectionAccepted, r.states.sectionRefer, r.states.sectionExcluded, r.constructionSection, r.yearBuilt.sectionId, r.sprinklers.sectionId, r.concentration.sectionId, r.loss.sectionId, r.discrepancy.sectionId];

/** Everything in the guide that can be tested without judgement. The triage agent cannot overrule these results. */
export function evaluateRules(x: Extraction, g: Guide): Finding[] {
  const r = g.rules, out: Finding[] = [];
  const add = (sectionId: string, outcome: Finding["outcome"], explanation: string) => {
    const s = g.sections.find((q) => q.id === sectionId)!;
    out.push({ sectionId, title: s.title, page: s.page, outcome, explanation, source: "rule" });
  };
  const locs = x.locations;
  const label = (i: number) => {
    const l = locs[i];
    return `Loc ${l.cells.location_no?.value ?? l.index}`;
  };
  const list = (idx: number[]) => idx.slice(0, 6).map(label).join(", ") + (idx.length > 6 ? ` and ${idx.length - 6} more` : "");
  const where = (f: (l: (typeof locs)[number]) => boolean) => locs.flatMap((l, i) => (f(l) ? [i] : []));

  if (locs.length) {
    const st = (l: (typeof locs)[number]) => normState(l.cells.state?.value);
    const outside = where((l) => !!st(l) && !r.states.accepted.includes(st(l)) && !r.states.refer.includes(st(l)));
    const refer = where((l) => r.states.refer.includes(st(l)));
    if (outside.length) add(r.states.sectionExcluded, "decline", `${list(outside)} outside licensed territory (${[...new Set(outside.map((i) => st(locs[i])))].join(", ")}).`);
    if (refer.length) add(r.states.sectionRefer, "refer", `${list(refer)} in a referral state (${[...new Set(refer.map((i) => st(locs[i])))].join(", ")}).`);
    if (!outside.length && !refer.length) add(r.states.sectionAccepted, "pass", `All ${locs.length} locations are in accepted states (${[...new Set(locs.map(st))].filter(Boolean).join(", ")}).`);

    const frame = where((l) => constructionClass(l.cells.construction?.value, g)?.appetite === "refer");
    const unknown = where((l) => !!l.cells.construction?.value && !constructionClass(l.cells.construction?.value, g));
    if (frame.length) add(r.constructionSection, "refer", `Frame construction (ISO 1) at ${list(frame)}. This is a guide exception.`);
    if (unknown.length) add(r.constructionSection, "refer", `Construction at ${list(unknown)} does not match an ISO class in the guide.`);
    if (!frame.length && !unknown.length) add(r.constructionSection, "pass", "Every location has an accepted construction type.");

    const old = where((l) => { const y = Number(l.cells.year_built?.value); return y > 0 && y < r.yearBuilt.referBefore; });
    const noYear = where((l) => !Number(l.cells.year_built?.value));
    if (old.length) add(r.yearBuilt.sectionId, "refer", `Built before ${r.yearBuilt.referBefore}: ${list(old)}.`);
    else if (!noYear.length) add(r.yearBuilt.sectionId, "pass", `Every building dates from ${r.yearBuilt.referBefore} or later.`);

    const bare = where((l) => l.tiv > r.sprinklers.requiredAboveLocationTiv && isNo(l.cells.sprinklered?.value));
    if (bare.length) add(r.sprinklers.sectionId, "refer", `No sprinklers at ${list(bare)}, each above ${money(r.sprinklers.requiredAboveLocationTiv)}.`);
    else add(r.sprinklers.sectionId, "pass", `No unsprinklered location above ${money(r.sprinklers.requiredAboveLocationTiv)}.`);

    const big = where((l) => l.tiv > r.concentration.referLocationTiv);
    if (big.length) add(r.concentration.sectionId, "refer", `${list(big)} above ${money(r.concentration.referLocationTiv)} at a single location.`);
  }

  const L = r.loss;
  const inc = parseMoney(field(x, "total_incurred_5yr")?.value) ?? x.claims.reduce((s, c) => s + c.incurred, 0);
  const prem = parseMoney(field(x, "total_premium_5yr")?.value);
  const ratio = prem ? inc / prem : null;
  const why: string[] = [];
  if (x.claims.length >= L.referClaimCount) why.push(`${x.claims.length} claims in ${L.years} years (trigger is ${L.referClaimCount})`);
  const large = x.claims.filter((c) => c.incurred > L.referSingleIncurred);
  if (large.length) why.push(`a single claim of ${money(Math.max(...large.map((c) => c.incurred)))} (trigger is above ${money(L.referSingleIncurred)})`);
  if (ratio != null && ratio > L.referLossRatio) why.push(`a loss ratio of ${(ratio * 100).toFixed(0)}% (trigger is above ${L.referLossRatio * 100}%)`);
  if (why.length) add(L.sectionId, "refer", `Loss history has ${why.join(", and ")}.`);
  else add(L.sectionId, "pass", `${x.claims.length} claim${x.claims.length === 1 ? "" : "s"} in ${L.years} years, ${money(inc)} incurred${ratio != null ? `, ${(ratio * 100).toFixed(0)}% loss ratio` : ""}. No trigger met.`);

  const app = parseMoney(field(x, "application_tiv")?.value);
  if (app && x.tiv) {
    const d = Math.abs(x.tiv - app) / app;
    if (d > r.discrepancy.referAbove) add(r.discrepancy.sectionId, "refer", `Schedule and application TIV differ by ${(d * 100).toFixed(1)}%.`);
    else if (d > r.discrepancy.flagAbove) add(r.discrepancy.sectionId, "pass", `Schedule and application TIV differ by ${(d * 100).toFixed(1)}%. Confirm with the broker before binding.`);
  }
  return out;
}

export function resolveOutcome(findings: Finding[]): Decision {
  return findings.some((f) => f.outcome === "decline") ? "decline" : findings.some((f) => f.outcome === "refer") ? "refer" : "quote";
}

export function requiredAuthority(tiv: number, rec: Decision, g: Guide): { tier: Tier; reason: string } {
  const base = tierForTiv(tiv, g), a = g.rules.authority;
  const band = base === "underwriter" ? `within ${money(a.underwriterMax)}` : base === "senior_underwriter" ? `between ${money(a.underwriterMax)} and ${money(a.seniorMax)}` : `above ${money(a.seniorMax)}`;
  if (rec === "refer") return { tier: nextTier(base), reason: `TIV ${money(tiv)} is ${band} (section 8.1). A guide exception goes one level up (section 8.2).` };
  return { tier: base, reason: `TIV ${money(tiv)} is ${band} (section 8.1).` };
}
