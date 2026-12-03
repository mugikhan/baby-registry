import { describe, expect, it } from "vitest";
import { E2E_GROUPS, planJobs } from "../scripts/affected-e2e/groups";
import { selectSpecs, type ImportGraph } from "../scripts/affected-e2e/select";

const graph: ImportGraph = new Map([
  ["src/routes/__root.tsx", ["src/styles.css", "src/components/Toast.tsx"]],
  ["src/routes/index.tsx", ["src/components/ItemCard.tsx", "src/lib/utils.ts"]],
  ["src/routes/admin.items.$id.tsx", ["src/components/admin/ItemForm.tsx", "src/lib/utils.ts"]],
  ["src/routes/api.admin.items.ts", ["src/server/admin/items.ts"]],
  ["src/routes/brand-new.tsx", ["src/components/New.tsx"]],
  ["src/components/ItemCard.tsx", ["src/lib/item-state.ts"]],
  ["src/components/admin/ItemForm.tsx", ["src/components/ItemCard.tsx"]],
  ["src/components/Toast.tsx", []],
]);

describe("selectSpecs", () => {
  it("runs only the admin item specs for an admin form change", () => {
    expect(selectSpecs({ changed: ["src/components/admin/ItemForm.tsx"], graph })).toEqual({
      kind: "some",
      specs: ["e2e/accessibility.spec.ts", "e2e/admin-items.spec.ts"],
    });
  });

  it("follows a shared file up to every route that imports it", () => {
    const selection = selectSpecs({ changed: ["src/lib/item-state.ts"], graph });
    expect(selection.kind).toBe("some");
    if (selection.kind !== "some") return;
    expect(selection.specs).toContain("e2e/filters.spec.ts");
    expect(selection.specs).toContain("e2e/admin-items.spec.ts");
    expect(selection.specs).not.toContain("e2e/admin-guests.spec.ts");
  });

  it("runs a changed spec on its own", () => {
    expect(selectSpecs({ changed: ["e2e/pin.spec.ts", "README.md"], graph })).toEqual({
      kind: "some",
      specs: ["e2e/pin.spec.ts"],
    });
  });

  it("runs nothing for docs and design notes", () => {
    expect(selectSpecs({ changed: ["DESIGN.md", ".impeccable/design.json"], graph })).toEqual({
      kind: "none",
    });
  });

  it.each([
    "src/styles.css",
    "src/components/Toast.tsx",
    "package.json",
    "e2e/helpers.ts",
    "drizzle/0009_new.sql",
    "playwright.config.ts",
    "src/routes/brand-new.tsx",
  ])("runs every spec when %s changes", (file) => {
    expect(selectSpecs({ changed: [file], graph }).kind).toBe("all");
  });
});

describe("planJobs", () => {
  const allSpecs = [
    "e2e/filters.spec.ts",
    "e2e/pin.spec.ts",
    "e2e/reserve.spec.ts",
    "e2e/admin-items.spec.ts",
    "e2e/accessibility.spec.ts",
  ];

  it("plans every group with no spec filter when every spec runs", () => {
    const jobs = planJobs({ selection: { kind: "all", reason: "test" }, allSpecs });
    expect(jobs.map((job) => job.name)).toEqual(E2E_GROUPS.map((group) => group.name));
    expect(jobs.every((job) => job.args.every((arg) => !arg.startsWith("e2e/")))).toBe(true);
  });

  it("plans only the groups that hold a selected spec, filtered to those specs", () => {
    const jobs = planJobs({
      selection: { kind: "some", specs: ["e2e/filters.spec.ts", "e2e/admin-items.spec.ts"] },
      allSpecs,
    });
    expect(jobs.map((job) => [job.name, job.args.filter((arg) => arg.startsWith("e2e/"))])).toEqual(
      [
        ["phones", ["e2e/filters.spec.ts"]],
        ["admin", ["e2e/admin-items.spec.ts"]],
      ],
    );
  });

  it("runs the mutating groups one test at a time and the phones in parallel", () => {
    const jobs = planJobs({ selection: { kind: "all", reason: "test" }, allSpecs });
    for (const job of jobs) {
      expect(job.args.includes("--workers=1")).toBe(job.name !== "phones");
    }
  });

  it("keeps a project name with a space as one argument", () => {
    const [phones] = planJobs({ selection: { kind: "all", reason: "test" }, allSpecs });
    expect(phones?.args).toContain("--project=Pixel 5");
  });

  it("joins each project to its flag so Playwright never reads a spec as a project", () => {
    const jobs = planJobs({
      selection: { kind: "some", specs: ["e2e/reserve.spec.ts"] },
      allSpecs,
    });
    expect(jobs.flatMap((job) => job.args)).not.toContain("--project");
  });

  it("plans no jobs when no spec is needed", () => {
    expect(planJobs({ selection: { kind: "none" }, allSpecs })).toEqual([]);
  });
});
