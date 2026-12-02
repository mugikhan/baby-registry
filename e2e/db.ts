import { execFileSync } from "node:child_process";

const WRANGLER = "node_modules/.bin/wrangler";
const TIMEOUT_MS = 20_000;

function runWrangler(args: readonly string[]): string {
  try {
    return execFileSync(WRANGLER, ["d1", "execute", "DB", "--local", ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: TIMEOUT_MS,
      // Skip the telemetry call: a slow network stalls the command on CI.
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    });
  } catch (error) {
    const output =
      error instanceof Error && "stderr" in error ? String(error.stderr).slice(-2000) : "";
    throw new Error(`wrangler d1 execute ${args.join(" ")} failed:\n${output}`, { cause: error });
  }
}

/** runSql runs one SQL command against the local D1. */
export function runSql(command: string) {
  runWrangler(["--command", command]);
}

/** queryJson runs one SQL command against the local D1 and returns wrangler's JSON output. */
export function queryJson(command: string): unknown {
  const output = runWrangler(["--json", "--command", command]);
  return JSON.parse(output.slice(output.indexOf("[")));
}

/** reseed restores the local D1 to db/seed.sql. */
export function reseed() {
  runWrangler(["--file", "db/seed.sql"]);
}
