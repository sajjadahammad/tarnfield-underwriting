export type SheetCell = { v: string | number | boolean | null; w: string } | null;
export type ParsedDoc =
  | { kind: "pdf"; pages: { page: number; text: string }[] }
  | { kind: "xlsx"; sheets: { name: string; rows: SheetCell[][] }[] }
  | { kind: "email"; text: string };
export type SourceDoc = { id: string; filename: string; receivedOrder: number; parsed: ParsedDoc };
