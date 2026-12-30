import { existsSync } from "node:fs";
/** Loads .env.local then .env. Variables that are already set win. */
for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
