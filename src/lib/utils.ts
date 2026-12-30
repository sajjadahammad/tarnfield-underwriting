import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...v: ClassValue[]) => twMerge(clsx(v));
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o });
const day = f({ month: "short", day: "numeric", year: "numeric" }), stamp = f({ month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const ok = (d: Date) => !Number.isNaN(+d);
export const fmtDate = (v?: string | Date | null) => { if (!v) return "—"; const d = new Date(v); return ok(d) ? day.format(d) : String(v); };
export const fmtStamp = (v?: string | Date | null) => { if (!v) return "—"; const d = new Date(v); return ok(d) ? `${stamp.format(d)} UTC` : String(v); };
export const daysUntil = (v?: string | null) => { if (!v) return null; const d = new Date(v); return ok(d) ? Math.ceil((+d - Date.now()) / 864e5) : null; };
