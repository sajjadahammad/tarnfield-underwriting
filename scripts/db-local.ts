/** Real Postgres (PGlite) on 127.0.0.1:54329, with data in .local-pg. No Docker or install needed. */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
const port = Number(process.env.LOCAL_DB_PORT ?? 54329);
async function main() {
  const db = await PGlite.create(process.env.LOCAL_DB_DIR ?? ".local-pg");
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  console.log(`Postgres is ready at postgres://postgres:postgres@127.0.0.1:${port}/postgres`);
  const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop);
}
main().catch((e) => { console.error(e); process.exit(1); });
