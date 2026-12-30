import type { ExtractedField, Extraction, FieldKey, LocationField, SovLocation } from "../src/lib/types";

const src = { sourceFile: "A.pdf", documentId: "a", location: "p.1", quote: "q", confidence: 0.95, verified: true };
export const fieldOf = (key: FieldKey, value: string, more: Partial<ExtractedField> = {}): ExtractedField => ({ key, value, ...src, ...more });
type Cells = Partial<Record<LocationField, string | number | null>>;
export const locationOf = (index: number, tiv: number, cells: Cells = {}): SovLocation => {
  const all: Cells = { location_no: index, address: `${index} Mill St`, city: "Columbus", state: "OH", occupancy: "Warehouse", construction: "Masonry Non-Combustible", year_built: 1995, square_feet: 40_000, sprinklered: "Yes", total_value: tiv, ...cells };
  return { index, tiv, cells: Object.fromEntries(Object.entries(all).map(([k, value]) => [k, { ...src, value }])) };
};
/** A clean, complete, in-appetite file. Each test changes one thing. */
export function extraction(o: Partial<Extraction> & { extra?: ExtractedField[] } = {}): Extraction {
  const locations = o.locations ?? [locationOf(1, 5_000_000)];
  const tiv = locations.reduce((n, l) => n + l.tiv, 0);
  const { extra = [], ...rest } = o, keys = new Set(extra.map((f) => f.key));
  const base = [fieldOf("insured_name", "Acme"), fieldOf("mailing_address", "1 Mill St"), fieldOf("industry", "Warehousing"), fieldOf("operations", "Dry goods"), fieldOf("policy_start_date", "2027-02-01"), fieldOf("application_tiv", String(tiv)), fieldOf("total_incurred_5yr", "0"), fieldOf("total_premium_5yr", "500000")];
  return { fields: [...base.filter((f) => !keys.has(f.key)), ...extra], claims: [], discrepancies: [], notes: "", sov: { sourceFile: "S.xlsx", sheet: "SOV", statedTotal: null, computedTotal: tiv }, tiv, ...rest, locations };
}
export const claimOf = (incurred: number) => ({ dateOfLoss: "2025-01-01", type: "Fire", status: "Closed", incurred, ...src });
