/** Selection is the e2e work a change needs: every spec, none, or a named subset. */
export type Selection =
  | { kind: "all"; reason: string }
  | { kind: "none" }
  | { kind: "some"; specs: string[] };

/** ImportGraph maps each source file to the source files it imports. */
export type ImportGraph = ReadonlyMap<string, readonly string[]>;

// Everything renders or serves through these, so a change here can break any spec.
const GLOBAL_FILES = new Set([
  "src/server.ts",
  "src/start.ts",
  "src/router.tsx",
  "src/routeTree.gen.ts",
  "src/routes/__root.tsx",
  "src/styles.css",
  "src/zod-config.ts",
]);

const GLOBAL_PATTERNS = [
  /^package\.json$/,
  /^pnpm-lock\.yaml$/,
  /^playwright\.config\.ts$/,
  /^vite\.config\.ts$/,
  /^tsconfig\.json$/,
  /^wrangler\.jsonc$/,
  /^\.dev\.vars\.example$/,
  /^db\//,
  /^drizzle\//,
  /^e2e\/(?!.*\.spec\.ts$)/,
  /^scripts\/affected-e2e\//,
  /^\.github\/workflows\//,
];

const spec = (name: string) => `e2e/${name}.spec.ts`;
const GUEST_LIST = ["filters", "freshness", "reserve", "smoke"].map(spec);

/** ROUTE_SPECS lists, per route file, the specs that load that page or call that endpoint. */
const ROUTE_SPECS: readonly [RegExp, readonly string[]][] = [
  [
    /^index\.tsx$/,
    [...GUEST_LIST, ...["bottom-sheet", "accessibility", "suggest", "email"].map(spec)],
  ],
  [/^pin\.tsx$/, ["pin", "security-headers", "accessibility", "filters"].map(spec)],
  [/^your-gifts\.tsx$/, ["reserve", "email", "suggest", "accessibility"].map(spec)],
  [/^m\.\$token\.ts$/, ["email", "admin-guests"].map(spec)],
  [/^img\.\$key\.ts$/, ["admin-items"].map(spec)],
  [/^api\.list\.ts$/, GUEST_LIST],
  [/^api\.(claims|funds)\b/, ["reserve", "email", "freshness", "accessibility"].map(spec)],
  [/^api\.(me|email-status)\b/, ["reserve", "email"].map(spec)],
  [/^api\.suggestions\b/, ["suggest"].map(spec)],
  [/^admin\.(tsx|index\.tsx)$/, ["admin", "admin-items", "admin-share", "accessibility"].map(spec)],
  [/^admin\.(items|categories)\b/, ["admin-items", "accessibility"].map(spec)],
  [/^admin\.guests\b/, ["admin-guests", "accessibility"].map(spec)],
  [/^admin\.(settings|activity)\b/, ["admin-settings", "accessibility"].map(spec)],
  [/^admin\.suggestions\b/, ["suggest", "accessibility"].map(spec)],
  [/^api\.admin\.(items|img|categories|claims|cash-gifts)\b/, ["admin", "admin-items"].map(spec)],
  [/^api\.admin\.guests\b/, ["admin", "admin-guests"].map(spec)],
  [/^api\.admin\.(settings|activity)\b/, ["admin", "admin-settings"].map(spec)],
  [/^api\.admin\.suggestions\b/, ["admin", "suggest"].map(spec)],
  [/^api\.admin\.invite\b/, ["admin", "admin-share"].map(spec)],
  [/^api\.admin\.me\b/, ["admin"].map(spec)],
];

const ROUTES_DIR = "src/routes/";

function specsForRoute(routeFile: string): readonly string[] | undefined {
  const name = routeFile.slice(ROUTES_DIR.length);
  return ROUTE_SPECS.find(([pattern]) => pattern.test(name))?.[1];
}

function invert(graph: ImportGraph): Map<string, string[]> {
  const importers = new Map<string, string[]>();
  for (const [file, imports] of graph) {
    for (const imported of imports) {
      importers.set(imported, [...(importers.get(imported) ?? []), file]);
    }
  }
  return importers;
}

/** routesAffectedBy walks importers up from a file until it reaches route or global files. */
function routesAffectedBy(file: string, importers: Map<string, string[]>) {
  const routes = new Set<string>();
  const seen = new Set<string>();
  const queue = [file];
  for (let current = queue.pop(); current !== undefined; current = queue.pop()) {
    if (seen.has(current)) continue;
    seen.add(current);
    if (GLOBAL_FILES.has(current)) return { global: current };
    if (current.startsWith(ROUTES_DIR)) {
      routes.add(current);
      continue;
    }
    queue.push(...(importers.get(current) ?? []));
  }
  return { routes };
}

/** selectSpecs picks the e2e specs that cover a set of changed files. */
export function selectSpecs({
  changed,
  graph,
}: {
  changed: readonly string[];
  graph: ImportGraph;
}): Selection {
  const importers = invert(graph);
  const specs = new Set<string>();

  for (const file of changed) {
    if (GLOBAL_FILES.has(file) || GLOBAL_PATTERNS.some((pattern) => pattern.test(file))) {
      return { kind: "all", reason: `${file} affects every page` };
    }
    if (/^e2e\/[^/]+\.spec\.ts$/.test(file)) {
      specs.add(file);
      continue;
    }
    if (!file.startsWith("src/")) continue;

    const affected = routesAffectedBy(file, importers);
    if ("global" in affected) {
      return { kind: "all", reason: `${file} reaches ${affected.global}` };
    }
    for (const route of affected.routes) {
      const routeSpecs = specsForRoute(route);
      if (!routeSpecs) return { kind: "all", reason: `${route} has no spec mapping` };
      for (const routeSpec of routeSpecs) specs.add(routeSpec);
    }
  }

  return specs.size === 0 ? { kind: "none" } : { kind: "some", specs: [...specs].sort() };
}
