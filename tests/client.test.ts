import { expect, test } from "bun:test";
test("v1 browser session binds CSRF to writes and exposes API errors", async () => {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (r) => {
      if (new URL(r.url).pathname !== "/api/v1/browser/session/")
        return Response.json({ detail: "Denied" }, { status: 403 });
      if (r.method === "GET") return Response.json({ csrf: "test-value" });
      return Response.json({
        received: r.headers.get("X-CSRFToken"),
        action: (await r.json()).action,
      });
    },
  });
  const original = process.env.VITE_API_ORIGIN;
  try {
    process.env.VITE_API_ORIGIN = server.url.origin;
    const { api } = await import("../src/api/core/client");
    await api("browser/session/");
    expect(await api("browser/session/", { action: "logout" })).toEqual({
      received: "test-value",
      action: "logout",
    });
    await expect(api("unknown/")).rejects.toThrow("Denied");
  } finally {
    if (original === undefined) delete process.env.VITE_API_ORIGIN;
    else process.env.VITE_API_ORIGIN = original;
    server.stop();
  }
});
