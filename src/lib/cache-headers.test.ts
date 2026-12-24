import { describe, expect, it } from "vitest";

import { ASSET_CACHE_CONTROL, HTML_CACHE_CONTROL, cacheControlFor, withCacheControl } from "./cache-headers";

describe("заголовки кэширования", () => {
  it("RS-LOAD-008: HTML-страницы — no-cache, no-store, must-revalidate", () => {
    expect(HTML_CACHE_CONTROL).toBe("no-cache, no-store, must-revalidate");
    expect(cacheControlFor("/", "text/html; charset=utf-8")).toBe(HTML_CACHE_CONTROL);
    expect(cacheControlFor("/play", "text/html")).toBe(HTML_CACHE_CONTROL);
  });

  it("RS-LOAD-008: файлы сборки с хешем — public, max-age=31536000, immutable", () => {
    expect(ASSET_CACHE_CONTROL).toBe("public, max-age=31536000, immutable");
    expect(cacheControlFor("/assets/index-abc123.js", "text/javascript")).toBe(ASSET_CACHE_CONTROL);
    expect(cacheControlFor("/_build/assets/styles-abc123.css", "text/css")).toBe(ASSET_CACHE_CONTROL);
  });

  it("RS-LOAD-008: ответ /api/room сохраняет свой no-store", () => {
    expect(cacheControlFor("/api/room", "application/json")).toBeNull();
    const api = new Response("{}", { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    expect(withCacheControl(new Request("http://x/api/room?room=A"), api).headers.get("cache-control")).toBe("no-store");
  });

  it("RS-LOAD-008: withCacheControl ставит заголовок и не меняет статус и тело", async () => {
    const page = new Response("<html></html>", { status: 404, headers: { "content-type": "text/html" } });
    const out = withCacheControl(new Request("http://x/nope"), page);
    expect(out.headers.get("cache-control")).toBe(HTML_CACHE_CONTROL);
    expect(out.status).toBe(404);
    expect(await out.text()).toBe("<html></html>");
  });
});
