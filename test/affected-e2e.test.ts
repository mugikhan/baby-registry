import { describe, expect, it } from "vitest";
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
