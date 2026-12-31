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
type PdfItem = { x: number; y: number; s: string };
/**
 * Sorts the text of a PDF page into lines of cells, top to bottom. Text too long for its table cell wraps onto a line
 * of its own, so it is put back in the cell above. The server and the highlighter must agree on this order.
 */
export function readingOrder<T extends PdfItem>(items: T[]): T[][][] {
  const lines: T[][] = [];
  for (const it of items) { const l = lines.find((x) => Math.abs(x[0].y - it.y) < 3); if (l) l.push(it); else lines.push([it]); }
  lines.sort((a, b) => b[0].y - a[0].y);
  const out: T[][][] = [];
  let lastY = 0;
  for (const l of lines) {
    l.sort((a, b) => a.x - b.x);
    const row = out.at(-1), cells = row && l.map((p) => row.findIndex((c) => Math.abs(c[0].x - p.x) < 2));
    // Only a table row (three cells or more), only below its later cells, and only words: a line of figures is a row of its own.
    const wrapped = row && cells && row.length >= 3 && l.length < row.length && lastY - l[0].y < 16 && cells.every((i) => i > 0) && l.every((p) => /[a-z]/i.test(p.s) && !/[$\d]/.test(p.s));
    if (wrapped) l.forEach((p, i) => row[cells[i]].push(p));
    else out.push(l.map((p) => [p]));
    lastY = l[0].y;
  }
  return out;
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
