import { afterEach, describe, expect, it, vi } from "vitest";

import * as api from "./api";

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("сетевой клиент", () => {
  it("RS-JOIN-015, RS-LOAD-011: 404 на join возвращается сразу, без повторов", async () => {
    const fetchMock = vi.fn(async () => reply(404, { error: "Комната не найдена" }));
    vi.stubGlobal("fetch", fetchMock);
    const startedAt = Date.now();
    const res = await api.joinRoom("ZZZZZ", "Аня");
    expect(Date.now() - startedAt).toBeLessThan(2000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ ok: false, status: 404, error: "Комната не найдена", offline: false, lost: false });
  });

  it("RS-LOAD-011: 404 на опрос повторяется всё окно переподключения и заканчивается признаком «связь потеряна»", async () => {
    const fetchMock = vi.fn(async () => reply(404, { error: "Комната не найдена" }));
    vi.stubGlobal("fetch", fetchMock);
    const offline: boolean[] = [];
    const res = await api.getRoomStatus("ABCDE", "token", {
      reconnectMs: 0,
      onOffline: (value) => offline.push(value),
    });
    expect(res).toMatchObject({ ok: false, status: 404, offline: true, lost: true });
    expect(offline).toEqual([true]);
  });

  it("RS-JOIN-011: сохранённый token отправляется в запросе join", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      reply(200, { token: "t-1", name: "Аня", phase: "lobby", version: 2, reconnected: true }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await api.joinRoom("ABCDE", "Вася", "t-1");
    expect(res.ok).toBe(true);
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      action: "join", room: "ABCDE", name: "Вася", token: "t-1",
    });
    await api.joinRoom("ABCDE", "Вася");
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).not.toHaveProperty("token");
  });

  it("RS-LOAD-007: отказы 409 name_taken, started и finished возвращаются кодом без повторов", async () => {
    for (const code of ["name_taken", "started", "finished"]) {
      const fetchMock = vi.fn(async () => reply(409, { error: code }));
      vi.stubGlobal("fetch", fetchMock);
      const res = await api.joinRoom("ABCDE", "Аня");
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(res).toMatchObject({ ok: false, status: 409, error: code, lost: false });
    }
  });

  it("RS-HOST-021: клиентской функции deleteRoom нет", () => {
    expect(Object.keys(api)).not.toContain("deleteRoom");
  });
});
