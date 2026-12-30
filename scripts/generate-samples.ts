/** Writes every sample document to public/samples. Same input, same bytes. */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import * as XLSX from "xlsx";
import { GUIDE_V21, GUIDE_V22_DRAFT } from "../src/lib/guide/content";
import type { Guide } from "../src/lib/guide/types";
import { parseDocument } from "../src/lib/parsing/parse";
import { locTiv, SAMPLES, sovTiv, type Sample, type SampleLocation } from "../src/lib/samples/definitions";

const OUT = path.join(process.cwd(), "public", "samples");
const FIXED = new Date("2026-12-01T00:00:00Z");
const INK = "#111318", MUTED = "#6B7280", RULE = "#D4D8E0", TINT = "#F4F5F7";
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
const longDate = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
type Pdf = InstanceType<typeof PDFDocument>;

function pdf(title: string, author: string, draw: (d: Pdf) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const d = new PDFDocument({ size: "LETTER", margin: 54, autoFirstPage: false, info: { Title: title, Author: author, CreationDate: FIXED, ModDate: FIXED } });
    const chunks: Buffer[] = [];
    d.on("data", (c: Buffer) => chunks.push(c)); d.on("end", () => resolve(Buffer.concat(chunks))); d.on("error", reject);
    draw(d); d.end();
  });
}
const W = 504;
function heading(d: Pdf, kicker: string, title: string) {
  d.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text(kicker.toUpperCase(), 54, 54, { characterSpacing: 0.8 });
  d.font("Times-Roman").fontSize(22).fillColor(INK).text(title, 54, 68, { width: W });
  d.moveTo(54, d.y + 8).lineTo(54 + W, d.y + 8).lineWidth(0.75).strokeColor(RULE).stroke();
  d.y += 22;
}
function sectionTitle(d: Pdf, t: string) {
  d.font("Helvetica-Bold").fontSize(10.5).fillColor(INK).text(t, 54, d.y + 6, { width: W });
  d.y += 6;
}
function row(d: Pdf, label: string, value: string) {
  const y = d.y;
  d.font("Helvetica").fontSize(9).fillColor(MUTED).text(label, 54, y, { width: 165 });
  d.font("Helvetica").fontSize(9.5).fillColor(INK).text(value, 225, y, { width: 333 });
  d.y = Math.max(d.y, y + 13) + 4;
  d.moveTo(54, d.y - 2).lineTo(558, d.y - 2).lineWidth(0.4).strokeColor(RULE).stroke();
  d.y += 3;
}
function table(d: Pdf, headers: string[], rows: string[][], widths: number[], size = 8.5) {
  const line = (cells: string[], bold: boolean) => {
    d.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size);
    const h = Math.max(...cells.map((c, i) => d.heightOfString(c, { width: widths[i] - 10 }))) + 9;
    const y = d.y;
    if (bold) d.rect(54, y, W, h).fill(TINT);
    let x = 54;
    cells.forEach((c, i) => { d.fillColor(INK).text(c, x + 5, y + 5, { width: widths[i] - 10 }); x += widths[i]; });
    d.y = y + h;
    d.moveTo(54, d.y).lineTo(558, d.y).lineWidth(0.4).strokeColor(RULE).stroke();
  };
  line(headers, true); rows.forEach((r) => line(r, false)); d.y += 10;
}
function footer(d: Pdf, left: string, right: string) {
  // Drop the margin while writing, otherwise pdfkit starts a new page.
  const m = d.page.margins.bottom; d.page.margins.bottom = 0;
  d.font("Helvetica").fontSize(7.5).fillColor(MUTED).text(left, 54, 752, { width: 380, lineBreak: false });
  d.text(right, 438, 752, { width: 120, align: "right", lineBreak: false });
  d.page.margins.bottom = m;
}

function application(s: Sample) {
  return pdf(`${s.insured} - Commercial Insurance Application`, s.broker.firm, (d) => {
    d.addPage(); heading(d, "Commercial insurance application", s.insured);
    sectionTitle(d, "1. Applicant");
    row(d, "Named insured", s.insured); row(d, "Mailing address", s.address); row(d, "Year established", String(s.established));
    row(d, "Annual revenue", usd(s.revenue)); row(d, "Industry", s.industry); row(d, "Description of operations", s.operations);
    sectionTitle(d, "2. Producer");
    row(d, "Brokerage", s.broker.firm); row(d, "Contact", `${s.broker.contact}, ${s.broker.email}`); row(d, "Telephone", s.broker.phone);
    sectionTitle(d, "3. Coverage requested");
    row(d, "Policy start date", longDate(s.start)); row(d, "Policy end date", longDate(s.end));
    row(d, "Lines of business", "Commercial property; general liability");
    row(d, "Total insured value", usd(s.appTiv)); row(d, "Number of locations", String(s.locations.length));
    row(d, "General liability limits", "$1,000,000 each occurrence / $2,000,000 general aggregate");
    footer(d, `${s.insured} application`, "Page 1 of 2");
    d.addPage(); heading(d, "Commercial insurance application", "Hazards, protection and declarations");
    sectionTitle(d, "4. Special hazards"); row(d, "Special hazards", s.hazards);
    row(d, "Sprinkler protection", s.locations.every((l) => l.sprinklered === "Yes") ? "All buildings fully sprinklered" : "See schedule of values for buildings without sprinklers");
    row(d, "Fire alarm", "Central station monitored");
    sectionTitle(d, "5. Prior insurance"); row(d, "Current carrier", s.priorCarrier);
    row(d, "Claims in the last 5 years", s.claims.length ? `${s.claims.length}, see loss runs` : "None");
    row(d, "Declined or non-renewed in 3 years", s.key === "tolland-pike" ? "Yes, carrier withdrew from the class" : "No");
    sectionTitle(d, "6. Declaration");
    d.font("Helvetica").fontSize(9).fillColor(INK).text("The applicant declares that the statements in this application are true to the best of their knowledge, and that no material fact has been withheld. Signing this form does not bind the applicant or the insurer to complete the insurance.", 54, d.y + 4, { width: W });
    d.y += 14; row(d, "Signed for the applicant", `Authorized officer, ${s.insured}`); row(d, "Date signed", longDate(s.receivedAt.slice(0, 10)));
    footer(d, `${s.insured} application`, "Page 2 of 2");
  });
}
function coveringNote(s: Sample) {
  return pdf(`${s.insured} - Covering note`, s.broker.firm, (d) => {
    d.addPage(); heading(d, s.broker.firm, `Submission: ${s.insured}`);
    d.font("Helvetica").fontSize(10).fillColor(INK);
    d.text(longDate(s.receivedAt.slice(0, 10)), 54, d.y, { width: W }).moveDown();
    d.text("Tarnfield Commercial Insurance, Underwriting Operations").moveDown();
    d.text(`Requested effective date: ${longDate(s.start)}`).moveDown();
    s.note.forEach((p) => d.text(p, { width: W, lineGap: 2 }).moveDown());
    d.text("Enclosed: application, schedule of values (Excel), five-year loss runs.").moveDown(2);
    d.text(s.broker.contact).text(s.broker.firm).text(`${s.broker.email}  ${s.broker.phone}`);
    footer(d, s.broker.firm, "Page 1 of 1");
  });
}
function lossRuns(s: Sample) {
  const total = s.claims.reduce((n, c) => n + c.paid + c.reserved, 0);
  return pdf(`${s.insured} - Loss runs`, s.priorCarrier, (d) => {
    d.addPage(); heading(d, `${s.priorCarrier} loss run`, s.insured);
    row(d, "Valuation date", longDate("2026-12-15")); row(d, "Experience period", "5 years: December 2021 to December 2026");
    row(d, "Total premium, 5 years", usd(s.premium5)); row(d, "Number of claims", String(s.claims.length)); row(d, "Total incurred, 5 years", usd(total));
    d.y += 8; sectionTitle(d, "Claim detail"); d.y += 4;
    if (!s.claims.length) d.font("Helvetica").fontSize(9.5).fillColor(INK).text("No claims reported in the experience period.", 54, d.y);
    else table(d, ["Date of loss", "Cause", "Status", "Paid", "Reserved", "Incurred", "Description"], s.claims.map((c) => [c.date, c.type, c.status, usd(c.paid), usd(c.reserved), usd(c.paid + c.reserved), c.note]), [66, 78, 48, 58, 58, 60, 136], 8);
    footer(d, `${s.priorCarrier} - confidential`, "Page 1 of 1");
  });
}
export function sovWorkbook(s: Sample, years?: number[]): Buffer {
  const cell = (l: SampleLocation, i: number, k: Sample["sov"]["order"][number]) =>
    k === "no" ? i + 1 : k === "total" ? locTiv(l) : k === "yearBuilt" ? (years?.[i] ?? l.yearBuilt) : l[k];
  const rows: (string | number | null)[][] = [...s.sov.titleRows.map((t, i) => [years && i === 0 ? `${t} (revision 2)` : t]), [], s.sov.headers, ...s.locations.map((l, i) => s.sov.order.map((k) => cell(l, i, k)))];
  if (s.sov.totalRow) {
    const sum = (f: (l: SampleLocation) => number) => s.locations.reduce((n, l) => n + f(l), 0);
    rows.push(s.sov.order.map((k, i) => (i === 0 ? "TOTAL" : k === "building" ? sum((l) => l.building) : k === "contents" ? sum((l) => l.contents) : k === "bi" ? sum((l) => l.bi) : k === "total" ? sovTiv(s) : null)));
  }
  const ws = XLSX.utils.aoa_to_sheet(rows);
  for (const [addr, c] of Object.entries(ws)) {
    if (addr.startsWith("!")) continue;
    const { c: col, r } = XLSX.utils.decode_cell(addr);
    const key = s.sov.order[col];
    if (r > s.sov.titleRows.length + 1 && typeof c.v === "number" && ["building", "contents", "bi", "total"].includes(key)) c.z = '"$"#,##0';
  }
  ws["!cols"] = s.sov.order.map((k) => ({ wch: ["address", "occupancy", "construction"].includes(k) ? 26 : 14 }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, s.sov.sheet);
  wb.Props = { Title: `${s.insured} schedule of values`, Author: s.broker.firm, CreatedDate: FIXED };
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
function guidePdf(g: Guide, draft: boolean) {
  return pdf(`Tarnfield Appetite Guide ${g.version}`, "Tarnfield Commercial Insurance", (d) => {
    const foot = (n: number) => footer(d, `Tarnfield Appetite Guide ${g.version}${draft ? " DRAFT" : ""}`, `Page ${n} of ${g.pageCount}`);
    d.addPage();
    d.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text("TARNFIELD COMMERCIAL INSURANCE", 54, 210, { characterSpacing: 1 });
    d.font("Times-Roman").fontSize(38).fillColor(INK).text("Appetite Guide", 54, 232);
    d.fontSize(18).text(g.title, 54, 284, { width: 400 });
    d.font("Helvetica").fontSize(11).fillColor(MUTED).text(`Version ${g.version}${draft ? " (draft, not approved for use)" : ""}`, 54, 350).text(`Effective ${longDate(g.effectiveDate)}`).text("For internal underwriting use");
    foot(1);
    d.addPage(); heading(d, "Appetite guide", "Contents");
    g.sections.forEach((s) => {
      const y = d.y;
      d.font("Helvetica").fontSize(10).fillColor(INK).text(`${s.id}   ${s.title}`, 54, y, { width: 440 }).text(String(s.page), 498, y, { width: 60, align: "right" });
      d.y = y + 22;
    });
    foot(2);
    for (let p = 3; p <= g.pageCount; p++) {
      d.addPage();
      const here = g.sections.filter((s) => s.page === p);
      here.forEach((s, i) => {
        if (i === 0) heading(d, `Section ${s.id}`, s.title);
        else { d.y += 14; d.font("Times-Roman").fontSize(17).fillColor(INK).text(`${s.id}  ${s.title}`, 54, d.y, { width: W }); d.y += 8; }
        s.body.forEach((b) => { d.font("Helvetica").fontSize(10.5).fillColor(INK).text(b, 54, d.y, { width: W, lineGap: 3 }); d.y += 10; });
        if (s.table) { d.y += 6; const n = s.table.headers.length; table(d, s.table.headers, s.table.rows, n === 3 ? [110, 294, 100] : Array(n).fill(W / n), 9.5); }
      });
      foot(p);
    }
  });
}

async function main() {
  const files: Record<string, Buffer> = {
    "Tarnfield_Appetite_Guide_v2.1.pdf": await guidePdf(GUIDE_V21, false),
    "Tarnfield_Appetite_Guide_v2.2_DRAFT.pdf": await guidePdf(GUIDE_V22_DRAFT, true),
  };
  for (const s of SAMPLES) {
    files[`${s.folder}/${s.files.application}`] = await application(s);
    files[`${s.folder}/${s.files.note}`] = await coveringNote(s);
    files[`${s.folder}/${s.files.lossRuns}`] = await lossRuns(s);
    files[`${s.folder}/${s.sov.file}`] = sovWorkbook(s);
    if (s.reply) files[`${s.folder}/${s.reply.sovFile}`] = sovWorkbook(s, s.reply.years);
  }
  let changed = 0;
  for (const [rel, bytes] of Object.entries(files)) {
    const p = path.join(OUT, rel); mkdirSync(path.dirname(p), { recursive: true });
    let old: Buffer | null = null; try { old = readFileSync(p); } catch {}
    if (!old || !old.equals(bytes)) { writeFileSync(p, bytes); changed++; }
  }
  const guide = await parseDocument("guide.pdf", new Uint8Array(files["Tarnfield_Appetite_Guide_v2.1.pdf"]));
  if (guide.parsed.kind !== "pdf" || guide.parsed.pages.length !== 22) throw new Error("The appetite guide must be exactly 22 pages.");
  const digest = createHash("sha256"); Object.keys(files).sort().forEach((k) => digest.update(files[k]));
  console.log(`${Object.keys(files).length} files, ${changed} changed, digest ${digest.digest("hex").slice(0, 12)}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
