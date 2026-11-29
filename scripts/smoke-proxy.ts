const baseUrl = process.env.PROXY_URL ?? "https://baby-registry-161.pages.dev";
const attempts = 5;
const delayMs = 3000;

interface Check {
  path: string;
  verify(response: Response): string | undefined;
}

function expectStatus(status: number): Check["verify"] {
  return (response) =>
    response.status === status ? undefined : `expected ${status}, got ${response.status}`;
}

const checks: Check[] = [
  {
    path: "/",
    verify(response) {
      const location = response.headers.get("location") ?? "";
      const isRedirect = response.status >= 300 && response.status < 400;
      return isRedirect && (location === "/pin" || location.endsWith("/pin"))
        ? undefined
        : `expected a redirect to /pin, got ${response.status} ${location}`;
    },
  },
  {
    path: "/pin",
    verify(response) {
      if (response.status !== 200) return `expected 200, got ${response.status}`;
      if (!response.headers.has("content-security-policy")) {
        return "missing content-security-policy";
      }
      if (!response.headers.get("x-robots-tag")?.includes("noindex")) {
        return "x-robots-tag lacks noindex";
      }
      return undefined;
    },
  },
  { path: "/admin", verify: expectStatus(404) },
  { path: "/api/admin/me", verify: expectStatus(404) },
  { path: "/Admin", verify: expectStatus(404) },
  { path: "/%61dmin", verify: expectStatus(404) },
  { path: "/api/list", verify: expectStatus(401) },
];

async function runCheck(check: Check): Promise<string | undefined> {
  let failure: string | undefined;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(new URL(check.path, baseUrl), { redirect: "manual" });
      failure = check.verify(response);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    if (failure === undefined) return undefined;
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return failure;
}

const failures: string[] = [];
for (const check of checks) {
  const failure = await runCheck(check);
  console.log(`${failure === undefined ? "ok  " : "FAIL"} ${check.path}`);
  if (failure !== undefined) failures.push(`${check.path}: ${failure}`);
}

if (failures.length > 0) {
  console.error(`Proxy smoke test failed against ${baseUrl}:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log(`Proxy smoke test passed against ${baseUrl}`);

export {};
