import type { Selection } from "./select.ts";

/** E2eGroup is one CI job: Playwright projects that run together on one runner and its own D1. */
export type E2eGroup = {
  name: string;
  projects: readonly string[];
  browsers: readonly ("chromium" | "webkit")[];
  /** specs the group's projects run; "read-only" means every spec outside the mutating groups. */
  specs: readonly string[] | "read-only";
};

/** E2E_GROUPS splits the suite into jobs of about 1 to 3 minutes each. */
export const E2E_GROUPS: readonly E2eGroup[] = [
  {
    name: "phones",
    projects: ["mobile-360", "Pixel 5", "iPhone SE"],
    browsers: ["chromium", "webkit"],
    specs: "read-only",
  },
  {
    name: "reserve",
    projects: ["mutating", "mutating-reserve"],
    browsers: ["chromium"],
    specs: ["e2e/freshness.spec.ts", "e2e/reserve.spec.ts"],
  },
  {
    name: "suggest-email",
    projects: ["mutating-suggest", "mutating-email"],
    browsers: ["chromium"],
    specs: ["e2e/suggest.spec.ts", "e2e/email.spec.ts"],
  },
  {
    name: "admin",
    projects: ["mutating-admin", "mutating-guests"],
    browsers: ["chromium"],
    specs: ["e2e/admin-items.spec.ts", "e2e/admin-guests.spec.ts"],
  },
  {
    name: "settings",
    projects: ["mutating-settings"],
    browsers: ["chromium"],
    specs: ["e2e/admin-settings.spec.ts"],
  },
  {
    name: "a11y",
    projects: ["a11y-mobile", "a11y-desktop"],
    browsers: ["chromium"],
    specs: ["e2e/accessibility.spec.ts"],
  },
];

/** E2eJob is one matrix entry for the CI e2e job. */
export type E2eJob = { name: string; args: string[]; browsers: string };

/** planJobs turns a selection into CI matrix entries, skipping groups with nothing to run. */
export function planJobs({
  selection,
  allSpecs,
}: {
  selection: Selection;
  allSpecs: readonly string[];
}): E2eJob[] {
  if (selection.kind === "none") return [];
  const mutating = new Set(
    E2E_GROUPS.flatMap((group) => (group.specs === "read-only" ? [] : group.specs)),
  );
  const readOnly = allSpecs.filter((spec) => !mutating.has(spec));

  return E2E_GROUPS.flatMap((group) => {
    const groupSpecs = group.specs === "read-only" ? readOnly : group.specs;
    const specs =
      selection.kind === "all" ? [] : groupSpecs.filter((spec) => selection.specs.includes(spec));
    if (selection.kind === "some" && specs.length === 0) return [];
    const projects = group.projects.flatMap((project) => ["--project", project]);
    // Without dependencies, the projects would run at once and reseed one D1 under each other.
    const serial = group.specs === "read-only" ? [] : ["--workers=1"];
    return [
      {
        name: group.name,
        args: [...serial, ...projects, ...specs],
        browsers: group.browsers.join(" "),
      },
    ];
  });
}
