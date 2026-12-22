import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { config } from "../config.js";
import * as schema from "./schema.js";

let instance: ReturnType<typeof create> | undefined;

function create() {
  const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 5 });
  // An idle connection dropped by the server must not crash the process.
  pool.on("error", (err) => console.error("database connection lost", err.message));
  return { pool, db: drizzle(pool, { schema }) };
}

/** Created on first use, so importing this module never needs a database. */
export function database() {
  return (instance ??= create());
}
export const db = () => database().db;
export async function closeDb() {
  await instance?.pool.end();
  instance = undefined;
}
