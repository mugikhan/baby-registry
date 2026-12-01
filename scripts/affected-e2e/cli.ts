import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import config from "../../playwright.config.ts";
import { E2E_GROUPS, planJobs } from "./groups.ts";
import { selectSpecs, type ImportGraph, type Selection } from "./select.ts";

const target = process.argv[2] ?? "origin/main";
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

function changedFiles(baseRef: string) {
  // Diff the working tree against the merge base so local, uncommitted edits count too.
  const mergeBase = git("merge-base", baseRef, "HEAD")[0] ?? baseRef;
  return [
    ...git("diff", "--name-only", mergeBase),
    ...git("ls-files", "--others", "--exclude-standard"),
  ];
}

const SOURCE_EXTENSIONS = [".ts", ".tsx"];
const IMPORT = /(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|import\s*\(?\s*["']([^"']+)["']/g;

function listSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return listSources(full);
    return SOURCE_EXTENSIONS.includes(path.extname(name)) ? [full] : [];
  });
}

function resolve(from: string, specifier: string): string | undefined {
  const bare = specifier.split("?")[0] ?? specifier;
  let base: string;
  if (bare.startsWith("@/")) base = path.join("src", bare.slice(2));
  else if (bare.startsWith(".")) base = path.join(path.dirname(from), bare);
  else return undefined;
  const candidates = [base, ...SOURCE_EXTENSIONS.map((ext) => base + ext)];
  candidates.push(...SOURCE_EXTENSIONS.map((ext) => path.join(base, `index${ext}`)));
  return candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile());
}

const graph: ImportGraph = new Map(
  listSources("src").map((file) => {
    const imports = [...readFileSync(file, "utf8").matchAll(IMPORT)]
      .map((match) => resolve(file, match[1] ?? match[2] ?? ""))
      .filter((target) => target !== undefined);
    return [file, imports];
  }),
);

const selection: Selection =
  target === "--all"
    ? { kind: "all", reason: "pushes to main run every spec" }
    : selectSpecs({ changed: changedFiles(target), graph });
const allSpecs = readdirSync("e2e")
  .filter((name) => name.endsWith(".spec.ts"))
  .map((name) => `e2e/${name}`);

const grouped = new Set(E2E_GROUPS.flatMap((group) => group.projects));
const ungrouped = (config.projects ?? [])
  .map((project) => project.name)
  .filter((name) => !name || !grouped.has(name));
if (ungrouped.length > 0) {
  throw new Error(`Add these Playwright projects to E2E_GROUPS: ${ungrouped.join(", ")}`);
}

switch (selection.kind) {
  case "all":
    console.error(`Running every spec: ${selection.reason}.`);
    break;
  case "none":
    console.error("No change needs an e2e spec.");
    break;
  case "some":
    console.error(`Running ${selection.specs.join(", ")}.`);
    break;
  default: {
    const _exhaustive: never = selection;
    throw new Error(`Unknown selection ${String(_exhaustive)}`);
  }
}
console.log(JSON.stringify(planJobs({ selection, allSpecs })));
