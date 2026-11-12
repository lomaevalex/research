import { describe, expect, it } from "vitest";

import { resolveDark } from "@/lib/theme";

describe("resolveDark", () => {
  it("светлая тема не зависит от системной настройки", () => {
    expect(resolveDark("light", true)).toBe(false);
    expect(resolveDark("light", false)).toBe(false);
  });

  it("тёмная тема всегда включает тёмный класс", () => {
    expect(resolveDark("dark", false)).toBe(true);
    expect(resolveDark("dark", true)).toBe(true);
  });

  it("системная тема следует настройке устройства", () => {
    expect(resolveDark("system", true)).toBe(true);
    expect(resolveDark("system", false)).toBe(false);
  });
});
