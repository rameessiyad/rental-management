import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";

export const API_ROOT = path.join(import.meta.dirname, "../..");

// Server binaries come from the platform package installed by `embedded-postgres`.
const platform = process.platform === "win32" ? "windows" : process.platform;
const binaries: { initdb: string; pg_ctl: string } = await import(
  `@embedded-postgres/${platform}-${process.arch}`
);

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
}

/**
 * A throwaway PostgreSQL server in the OS temp directory. Tests and local previews use it so
 * that they can never read from or write to a real (Neon) database.
 */
export async function startPostgres() {
  const directory = await mkdtemp(path.join(tmpdir(), "rental-pg-"));
  const data = path.join(directory, "data");
  const port = await freePort();
  // The server inherits pg_ctl's handles, so they must not be pipes.
  const run = (binary: string, args: string[]) => execFileSync(binary, args, { stdio: "ignore" });

  run(binaries.initdb, ["-D", data, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--locale=C"]);
  run(binaries.pg_ctl, [
    "-D",
    data,
    "-l",
    path.join(directory, "server.log"),
    "-o",
    `-p ${port} -h 127.0.0.1`,
    "-w",
    "start",
  ]);
  const stop = async () => {
    run(binaries.pg_ctl, ["-D", data, "-m", "fast", "-w", "stop"]);
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };

  const admin = new pg.Client({
    connectionString: `postgresql://postgres@127.0.0.1:${port}/postgres`,
  });
  await admin.connect();
  await admin.query("CREATE DATABASE rental_test");
  await admin.end();

  return { url: `postgresql://postgres@127.0.0.1:${port}/rental_test`, stop };
}

/** Runs the Prisma CLI against `url`, overriding anything in apps/api/.env. */
export function prismaCli(url: string, args: string[]): string {
  const cli = path.join(API_ROOT, "../../node_modules/prisma/build/index.js");
  return execFileSync(process.execPath, [cli, ...args], {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}
