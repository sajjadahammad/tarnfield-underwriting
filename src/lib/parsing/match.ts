/** Quote matching shared by server verification and the browser highlighter. Pure, no dependencies. */
const keep = (c: string) => /[a-z0-9$%.]/i.test(c);

export function squash(s: string): string {
  let out = "";
  for (const c of s) if (keep(c)) out += c.toLowerCase();
  return out;
}

/** Finds which text items a quote covers, ignoring spacing, punctuation and case. A quote may not cut a number short: "$41,900" is not found in "$41,900,000". */
export function matchItems(items: string[], quote: string): number[] {
  const q = squash(quote);
  if (q.length < 2) return [];
  let hay = "";
  const owner: number[] = [], pos: number[] = [];
  items.forEach((it, i) => { for (let j = 0; j < it.length; j++) if (keep(it[j])) { hay += it[j].toLowerCase(); owner.push(i); pos.push(j); } });
  for (let at = hay.indexOf(q); at >= 0; at = hay.indexOf(q, at + 1)) {
    const end = at + q.length - 1;
    const before = items[owner[at]].slice(0, pos[at]), after = items[owner[end]].slice(pos[end] + 1);
    if (/\d/.test(hay[at]) && /\d[.,]?$/.test(before)) continue;
    if (/\d/.test(hay[end]) && /^[.,]?\d/.test(after)) continue;
    return [...new Set(owner.slice(at, end + 1))];
  }
  return [];
}
export const containsQuote = (text: string, quote: string) => matchItems([text], quote).length > 0;

export const colLetter = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
export const colIndex = (l: string) => [...l.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export type CellRef = { sheet: string | null; row: number; col: number };
/** Accepts `SOV!F14`, `SOV!R14:F` and `R14:F`. Rows are 1-based, columns are 0-based. */
export function parseCellRef(loc: string): CellRef | null {
  const bang = loc.lastIndexOf("!");
  const sheet = bang >= 0 ? loc.slice(0, bang).replace(/^'|'$/g, "") : null;
  const ref = loc.slice(bang + 1).trim();
  const rc = ref.match(/^R(\d+):([A-Z]{1,3})$/i);
  if (rc) return { sheet, row: Number(rc[1]), col: colIndex(rc[2]) };
  const a1 = ref.match(/^\$?([A-Z]{1,3})\$?(\d+)$/i);
  return a1 ? { sheet, row: Number(a1[2]), col: colIndex(a1[1]) } : null;
}
export const formatCellRef = (sheet: string, row: number, col: number) => `${sheet}!R${row}:${colLetter(col)}`;
export const parsePageRef = (loc: string) => {
  const m = loc.match(/(?:p(?:age)?\.?\s*)(\d+)/i) ?? loc.match(/^(\d+)$/);
  return m ? Number(m[1]) : null;
};
