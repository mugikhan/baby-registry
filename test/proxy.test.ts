import { describe, expect, it } from "vitest";
import proxy from "../proxy/public/_worker.js";
import { isAdminPath } from "../proxy/public/admin-path.js";

describe("isAdminPath", () => {
  it.each([
    "/admin",
    "/admin/x",
    "/api/admin",
    "/api/admin/me",
    "/Admin",
    "/%61dmin",
    "/%2561dmin",
    "//admin",
    "/x/../admin",
    "/api//admin",
    "/%E0%A4%A",
  ])("refuses %s", (pathname) => {
    expect(isAdminPath(pathname)).toBe(true);
  });

  it.each(["/", "/pin", "/api/list", "/administer"])("forwards %s", (pathname) => {
    expect(isAdminPath(pathname)).toBe(false);
  });
});

describe("proxy worker", () => {
  it("passes the same request object to the binding", async () => {
    const seen: Request[] = [];
    const WORKER = {
      fetch: async (request: Request) => {
        seen.push(request);
        return new Response("ok");
      },
    };
    const request = new Request("https://example.com/pin", { method: "POST", body: "x" });

    const response = await proxy.fetch(request, { WORKER });

    expect(await response.text()).toBe("ok");
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBe(request);
  });

  it("answers 404 for admin paths without calling the binding", async () => {
    const WORKER = {
      fetch: async (): Promise<Response> => {
        throw new Error("must not be called");
      },
    };

    const response = await proxy.fetch(new Request("https://example.com/%61dmin"), { WORKER });

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not found");
  });
});
