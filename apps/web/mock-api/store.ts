import type { Db } from "./db";
import { seed } from "./seed";

/* One in-memory database per server process; survives hot reloads in dev. */
const g = globalThis as unknown as { __flowpilotDb?: Db };

export function getDb(): Db {
  g.__flowpilotDb ??= seed();
  return g.__flowpilotDb;
}

export function resetDb() {
  g.__flowpilotDb = seed();
}
