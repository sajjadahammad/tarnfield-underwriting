import * as XLSX from "xlsx";
import type { ParsedDoc, SheetCell } from "./types";

export const LIMITS = { files: 10, fileBytes: 4_000_000, pages: 80, rows: 2000, cols: 60, sheets: 12 };
export class ParseError extends Error {}

export async function parseDocument(filename: string, bytes: Uint8Array): Promise<{ mime: string; parsed: ParsedDoc }> {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  if (bytes.byteLength > LIMITS.fileBytes) throw new ParseError(`${filename} is larger than 4 MB.`);
  if (ext === "pdf") return { mime: "application/pdf", parsed: await parsePdf(filename, bytes) };
  if (ext === "xlsx" || ext === "csv")
    return { mime: ext === "csv" ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", parsed: parseSheet(filename, bytes) };
  throw new ParseError(`${filename}: only PDF, XLSX and CSV files are accepted.`);
}

export type PdfLine = { y: number; parts: { x: number; s: string }[] };
/** Text too long for its table cell wraps onto a line of its own. This puts it back in the cell above. */
export function joinWrappedCells(lines: PdfLine[]): PdfLine[] {
  const out: PdfLine[] = [];
  let lastY = 0;
  for (const l of lines) {
    const row = out.at(-1), cells = row && l.parts.map((p) => row.parts.findIndex((c) => Math.abs(c.x - p.x) < 2));
    // Only a table row (three cells or more), only below its later cells, and only words: a line of figures is a row of its own.
    const wrapped = row && cells && row.parts.length >= 3 && l.parts.length < row.parts.length && lastY - l.y < 16 && cells.every((i) => i > 0) && l.parts.every((p) => /[a-z]/i.test(p.s) && !/[$\d]/.test(p.s));
    if (wrapped) l.parts.forEach((p, i) => { row.parts[cells[i]].s += ` ${p.s.trim()}`; });
    else out.push({ y: l.y, parts: l.parts.map((p) => ({ x: p.x, s: p.s.trim() })) });
    lastY = l.y;
  }
  return out;
}

async function parsePdf(filename: string, bytes: Uint8Array): Promise<ParsedDoc> {
  if (Buffer.from(bytes.slice(0, 5)).toString("latin1") !== "%PDF-") throw new ParseError(`${filename} is not a valid PDF.`);
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // pdf.js takes ownership of the buffer, so pass a copy.
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0 });
  try {
    const doc = await task.promise;
    if (doc.numPages > LIMITS.pages) throw new ParseError(`${filename} has more than ${LIMITS.pages} pages.`);
    const pages: { page: number; text: string }[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      const lines: PdfLine[] = [];
      for (const it of content.items) {
        if (!("str" in it) || !it.str.trim()) continue;
        const x = it.transform[4] as number, y = it.transform[5] as number;
        const line = lines.find((l) => Math.abs(l.y - y) < 3);
        if (line) line.parts.push({ x, s: it.str });
        else lines.push({ y, parts: [{ x, s: it.str }] });
      }
      lines.sort((a, b) => b.y - a.y);
      for (const l of lines) l.parts.sort((a, b) => a.x - b.x);
      pages.push({ page: n, text: joinWrappedCells(lines).map((l) => l.parts.map((p) => p.s).join("  ")).join("\n") });
    }
    return { kind: "pdf", pages };
  } catch (e) {
    if (e instanceof ParseError) throw e;
    throw new ParseError(`${filename} could not be read as a PDF.`);
  } finally {
    await task.destroy();
  }
}

function parseSheet(filename: string, bytes: Uint8Array): ParsedDoc {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, { type: "array", cellFormula: false, cellHTML: false, cellStyles: false, sheetRows: LIMITS.rows, dense: false });
  } catch {
    throw new ParseError(`${filename} could not be read as a spreadsheet.`);
  }
  const sheets = wb.SheetNames.slice(0, LIMITS.sheets).map((name) => {
    const ws = wb.Sheets[name];
    const rows: SheetCell[][] = [];
    if (ws["!ref"]) {
      const range = XLSX.utils.decode_range(ws["!ref"]);
      // Start at row 1, column A, so indexes equal the real spreadsheet coordinates.
      for (let r = 0; r <= Math.min(range.e.r, LIMITS.rows - 1); r++) {
        const row: SheetCell[] = [];
        for (let c = 0; c <= Math.min(range.e.c, LIMITS.cols - 1); c++) {
          const cell = ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
          if (!cell || cell.v == null || cell.v === "") { row.push(null); continue; }
          const v = cell.v instanceof Date ? cell.v.toISOString().slice(0, 10) : cell.v;
          row.push({ v, w: cell.w ?? String(v) });
        }
        rows.push(row);
      }
    }
    return { name, rows };
  });
  return { kind: "xlsx", sheets };
}
