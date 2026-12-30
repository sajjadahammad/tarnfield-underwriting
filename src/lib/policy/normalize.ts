const SUFFIX = /\b(incorporated|inc|company|co|corporation|corp|llc|llp|ltd|limited|group|the)\b/g;
/** "Tolland Furniture Co." and "Tolland Furniture Company" both become "tolland furniture". */
export const normalizeName = (s: string) =>
  s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ").replace(SUFFIX, " ").replace(/\s+/g, " ").trim();
