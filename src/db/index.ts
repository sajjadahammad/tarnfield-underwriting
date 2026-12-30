import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
const g = globalThis as unknown as { __tarnfieldDb?: Db };

function connect(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");
  // The local PGlite server shares one session between connections, so it only gets one.
  const max = Number(process.env.DB_POOL_MAX) || (url.includes(":54329") ? 1 : 5);
  // prepare:false keeps Neon and Supabase transaction poolers happy.
  return drizzle(postgres(url, { max, prepare: false, idle_timeout: 20, onnotice: () => {} }), { schema });
}

/** Connects on first use, so `next build` does not need a database. */
export const db: Db = new Proxy({} as Db, {
  get(_t, prop) {
    const real = (g.__tarnfieldDb ??= connect());
    const v = Reflect.get(real, prop);
    return typeof v === "function" ? v.bind(real) : v;
  },
});
export * as t from "./schema";
