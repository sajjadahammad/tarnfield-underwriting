"use client";
import { ChevronLeft, ChevronRight, Download, TriangleAlert } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { colLetter, matchItems, parseCellRef, parsePageRef } from "@/lib/parsing/match";
import type { ParsedDoc } from "@/lib/parsing/types";
import type { Provenance } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PageOutline } from "./skeletons";
import { Button } from "./ui/button";
import { Spinner } from "./ui/spinner";

export type ViewDoc = { id: string; filename: string; parsed: ParsedDoc; url: string };
export type Target = { docId: string; location: string; quote: string; n: number };
type Ctx = { target: Target | null; show: (docId: string, location: string, quote?: string) => void };
const SourceContext = createContext<Ctx>({ target: null, show: () => {} });
export const useSource = () => useContext(SourceContext);

export function SourceProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);
  const value = useMemo<Ctx>(() => ({ target, show: (docId, location, quote = "") => {
    setTarget((t) => ({ docId, location, quote, n: (t?.n ?? 0) + 1 }));
    // On small screens the viewer sits below the fold.
    if (window.matchMedia("(width < 72rem)").matches) document.getElementById("source-viewer")?.scrollIntoView({ behavior: "smooth" });
  } }), [target]);
  return <SourceContext.Provider value={value}>{children}</SourceContext.Provider>;
}

const shortLocation = (s: string) => (s.includes("!") ? s.slice(s.lastIndexOf("!") + 1) : s);

/** The clickable citation beside every figure. */
export function SourceChip({ p, compact }: { p: Provenance; compact?: boolean }) {
  const { target, show } = useSource();
  const on = !!target && target.docId === p.documentId && target.location === p.location && target.quote === p.quote;
  if (!p.documentId) return <span className="cite inline-flex items-center gap-1 text-bad"><TriangleAlert className="size-3" />No source found</span>;
  return (
    <button type="button" onClick={() => show(p.documentId!, p.location, p.quote)} aria-pressed={on} aria-label={`Show source: ${p.sourceFile}, ${p.location}${p.verified ? "" : ", quote not confirmed"}`}
      className={cn("cite inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 text-left transition-colors", on ? "border-source-dot bg-source-bg text-source ring-2 ring-source-dot/40" : "border-line bg-subtle text-ink-2 hover:border-sky-200 hover:bg-sky-50 hover:text-source")}>
      {!p.verified && <TriangleAlert aria-hidden className="size-3 shrink-0 text-warn-dot" />}<span className="truncate">{compact ? shortLocation(p.location) : `${p.sourceFile} · ${shortLocation(p.location)}`}</span>
    </button>
  );
}
/** A figure that is itself the link to its cell. Used in the dense schedule table. */
export function SourceValue({ p, children, className }: { p: Provenance; children: React.ReactNode; className?: string }) {
  const { target, show } = useSource();
  const on = !!target && target.docId === p.documentId && target.location === p.location;
  return <button type="button" disabled={!p.documentId} onClick={() => show(p.documentId!, p.location, p.quote)} aria-label={`${String(p.quote || "empty cell")}. Show ${p.location}`} className={cn("rounded-md px-1.5 py-0.5 tabular-nums transition-colors hover:bg-sky-50 hover:text-source", on && "bg-source-bg text-source ring-2 ring-source-dot/40", className)}>{children}</button>;
}

export function SourceViewer({ docs }: { docs: ViewDoc[] }) {
  const { target, show } = useSource();
  const doc = docs.find((d) => d.id === target?.docId) ?? docs.find((d) => d.parsed.kind === "pdf") ?? docs[0];
  const t = target?.docId === doc?.id ? target : null;
  if (!doc) return <section id="source-viewer" className="glass p-6 text-ink-2">No documents were attached.</section>;
  return (
    <section id="source-viewer" aria-label="Source document" className="glass flex min-h-0 flex-col p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="display text-title-sm">Source</h2>
        <Button asChild variant="ghost" size="sm"><a href={doc.url} download={doc.filename}><Download className="size-3.5" />Original file</a></Button>
      </div>
      <div role="tablist" aria-label="Documents" className="mb-3 flex gap-1 overflow-x-auto pb-1">
        {docs.map((d) => <button key={d.id} role="tab" type="button" aria-selected={d.id === doc.id} onClick={() => show(d.id, d.parsed.kind === "pdf" ? "p.1" : d.parsed.kind === "email" ? "email" : "")} className={cn("whitespace-nowrap rounded-full px-3 py-1.5 text-micro font-semibold transition-colors", d.id === doc.id ? "bg-ink text-white" : "bg-white/70 text-ink-2 hover:bg-white")}>{d.filename}</button>)}
      </div>
      {doc.parsed.kind === "pdf" ? <PdfView key={doc.id} url={doc.url} location={t?.location ?? "p.1"} quote={t?.quote ?? ""} n={t?.n ?? 0} onPage={(p) => show(doc.id, `p.${p}`)} />
        : doc.parsed.kind === "email" ? <EmailView text={doc.parsed.text} quote={t?.quote ?? ""} />
        : <SheetView parsed={doc.parsed} location={t?.location ?? ""} n={t?.n ?? 0} />}
      {t?.quote && <p className="mt-3 rounded-control bg-source-bg px-3 py-2 text-xs text-source"><span className="font-semibold">Quoted from {t.location}: </span>{t.quote}</p>}
    </section>
  );
}

function EmailView({ text, quote }: { text: string; quote: string }) {
  const words = text.split(/(\s+)/), hit = new Set(quote ? matchItems(words, quote) : []);
  return <div className="card pane-scroll min-h-0 flex-1 whitespace-pre-wrap p-5 leading-relaxed text-ink-2">{words.map((w, i) => (hit.has(i) ? <mark key={i} className="rounded-sm bg-source-bg text-source">{w}</mark> : w))}</div>;
}

const WINDOW = 200;
function SheetView({ parsed, location, n }: { parsed: Extract<ParsedDoc, { kind: "xlsx" }>; location: string; n: number }) {
  const ref = parseCellRef(location), [tab, setTab] = useState<string | null>(null), cell = useRef<HTMLTableCellElement>(null);
  const sheet = parsed.sheets.find((s) => s.name === (ref?.sheet ?? tab)) ?? parsed.sheets[0];
  useEffect(() => { cell.current?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); }, [location, n]);
  if (!sheet) return <div className="card p-5 text-ink-2">This workbook is empty.</div>;
  const start = ref && ref.row > WINDOW ? ref.row - WINDOW / 2 : 1, rows = sheet.rows.slice(start - 1, start - 1 + WINDOW), cols = Math.max(0, ...rows.map((r) => r.length));
  return (
    <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="pane-scroll min-h-0 flex-1 overflow-x-auto">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead className="sticky top-0 z-10 bg-subtle"><tr><th className="border-b border-r border-line px-2 py-1.5"><span className="sr-only">Row</span></th>{Array.from({ length: cols }, (_, c) => <th key={c} scope="col" className={cn("cite border-b border-r border-line px-2 py-1.5 font-medium text-ink-3", ref?.col === c && "bg-source-bg text-source")}>{colLetter(c)}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => { const row = start + i, here = ref?.row === row; return (
            <tr key={row} className={cn(here && "bg-sky-50")}>
              <th scope="row" className={cn("cite border-b border-r border-line bg-subtle px-2 py-1.5 font-medium text-ink-3", here && "bg-source-bg text-source")}>{row}</th>
              {Array.from({ length: cols }, (_, c) => { const on = here && ref?.col === c, v = r[c]; return <td key={c} ref={on ? cell : undefined} className={cn("whitespace-nowrap border-b border-r border-line px-2 py-1.5", typeof v?.v === "number" && "text-right", on && "bg-source-bg font-semibold text-source outline-2 -outline-offset-2 outline-source-dot")}>{v?.w ?? ""}</td>; })}
            </tr>); })}</tbody>
        </table>
      </div>
      <div className="flex gap-1 border-t border-line bg-subtle px-2 py-1.5">{parsed.sheets.map((s) => <button key={s.name} type="button" onClick={() => setTab(s.name)} className={cn("rounded-md px-2.5 py-1 text-micro font-medium", s === sheet ? "bg-white shadow-control" : "text-ink-3")}>{s.name}</button>)}{sheet.rows.length > WINDOW && <span className="caption ml-auto self-center">Rows {start} to {start + rows.length - 1} of {sheet.rows.length}</span>}</div>
    </div>
  );
}

type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;
export function PdfView({ url, location, quote, n, onPage }: { url: string; location: string; quote: string; n: number; onPage: (p: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null), [error, setError] = useState(false), [width, setWidth] = useState(0), [drawn, setDrawn] = useState<number | null>(null);
  const page = Math.min(Math.max(1, parsePageRef(location) ?? 1), doc?.numPages ?? 1);

  useEffect(() => {
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined, gone = false;
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        if (gone) return;
        task = pdfjs.getDocument({ url });
        const d = await task.promise;
        if (!gone) setDoc(d);
      } catch (e) { if (!gone) { console.error(e); setError(true); } }
    })();
    return () => { gone = true; void task?.destroy(); };
  }, [url]);
  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    o.observe(box.current); return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!doc || !width || !canvas.current) return;
    let gone = false, job: import("pdfjs-dist").RenderTask | undefined;
    void (async () => {
      try {
        const p = await doc.getPage(page), dpr = Math.min(window.devicePixelRatio || 1, 2), scale = (width / p.getViewport({ scale: 1 }).width) * dpr, viewport = p.getViewport({ scale });
        const off = document.createElement("canvas"); off.width = viewport.width; off.height = viewport.height;
        job = p.render({ canvas: off, viewport }); await job.promise;
        const items = (await p.getTextContent()).items.flatMap((i) => ("str" in i && i.str.trim() ? [i] : []));
        if (gone || !canvas.current) return;
        // Same reading order as the server, so the same quotes match.
        const lines: { y: number; items: typeof items }[] = [];
        for (const it of items) { const y = it.transform[5]; const l = lines.find((x) => Math.abs(x.y - y) < 3); if (l) l.items.push(it); else lines.push({ y, items: [it] }); }
        const ordered = lines.sort((a, b) => b.y - a.y).flatMap((l) => l.items.sort((a, b) => a.transform[4] - b.transform[4]));
        const hits = quote ? matchItems(ordered.map((i) => i.str), quote).map((i) => ordered[i]) : [];
        const out = canvas.current, g = out.getContext("2d")!; out.width = off.width; out.height = off.height; g.drawImage(off, 0, 0); setDrawn(page);
        const css = getComputedStyle(document.documentElement); let top = Infinity;
        for (const h of hits) {
          const [x, y] = viewport.convertToViewportPoint(h.transform[4], h.transform[5]), hh = (h.height || 10) * scale, pad = 3 * dpr;
          g.globalCompositeOperation = "multiply"; g.fillStyle = css.getPropertyValue("--color-source-bg"); g.fillRect(x - pad, y - hh - pad, h.width * scale + pad * 2, hh * 1.25 + pad * 2);
          g.globalCompositeOperation = "source-over"; g.fillStyle = css.getPropertyValue("--color-source-dot"); g.fillRect(x - pad, y + hh * 0.25 + pad, h.width * scale + pad * 2, 1.5 * dpr);
          top = Math.min(top, (y - hh) / dpr);
        }
        box.current?.scrollTo({ top: Number.isFinite(top) ? Math.max(0, top - 140) : 0, behavior: "smooth" });
      } catch (e) { if (!gone && (e as Error).name !== "RenderingCancelledException") { console.error(e); setError(true); } }
    })();
    return () => { gone = true; job?.cancel(); };
  }, [doc, page, quote, width, n]);

  if (error) return <div className="card p-5 text-ink-2">This PDF could not be displayed. Download the original file to read it.</div>;
  return (
    <div className="card flex min-h-96 flex-1 flex-col overflow-hidden">
      <div ref={box} className="pane-scroll min-h-0 flex-1">{drawn == null && <div role="status" className="p-4"><span className="sr-only">Loading document</span><PageOutline /></div>}<canvas ref={canvas} role="img" aria-label={`Page ${page}${quote ? `. Highlighted: ${quote}` : ""}`} className={cn("w-full transition-opacity", drawn == null ? "hidden" : "block", drawn !== null && drawn !== page && "opacity-50")} /></div>
      {doc && doc.numPages > 1 && <div className="flex items-center justify-center gap-2 border-t border-line bg-subtle py-1"><Button variant="ghost" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="size-4" /></Button><span className="text-xs tabular-nums text-ink-2">Page {page} of {doc.numPages}</span>{drawn !== page && <Spinner className="text-ink-3" />}<Button variant="ghost" size="icon" aria-label="Next page" disabled={page >= doc.numPages} onClick={() => onPage(page + 1)}><ChevronRight className="size-4" /></Button></div>}
    </div>
  );
}
