export const RECONNECT_WINDOW_MS = 28_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const jitter = (base: number, spread: number) => base + (Math.random() * 2 - 1) * spread;

export type ApiResult<T> =
  | { ok: true; data: T; offline: false }
  | { ok: false; status: number; error: string; offline: boolean; lost: boolean };

export type ApiOptions = {
  onOffline?: (offline: boolean) => void;
  reconnectMs?: number;
  retry404?: boolean;
};

/**
 * fetch wrapper: retries 429 after 1.5–2.5s; on network errors/404 keeps retrying
 * for RECONNECT_WINDOW_MS (anti-panic) before reporting the session as lost.
 * With `retry404: false` a 404 is returned at once (join into a missing room).
 * Never clears local session itself.
 */
export async function apiFetch<T>(
  input: string,
  init?: RequestInit,
  opts: ApiOptions = {},
): Promise<ApiResult<T>> {
  const deadline = Date.now() + (opts.reconnectMs ?? RECONNECT_WINDOW_MS);
  let offline = false;
  let lastStatus = 0;
  let lastError = "Нет связи с сервером";
  for (;;) {
    try {
      const res = await fetch(input, {
        ...init,
        headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
      });
      if (res.status === 429) {
        await sleep(jitter(2000, 500));
        continue;
      }
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        if (offline) opts.onOffline?.(false);
        return { ok: true, data: body as T, offline: false };
      }
      lastStatus = res.status;
      lastError = (body as { error?: string }).error ?? `Ошибка ${res.status}`;
      if (res.status !== 404 || opts.retry404 === false) {
        return { ok: false, status: res.status, error: lastError, offline: false, lost: false };
      }
    } catch {
      lastStatus = 0;
      lastError = "Нет связи с сервером";
    }
    if (!offline) {
      offline = true;
      opts.onOffline?.(true);
    }
    if (Date.now() >= deadline) {
      return { ok: false, status: lastStatus, error: lastError, offline: true, lost: true };
    }
    await sleep(jitter(2000, 500));
  }
}

const post = <T>(body: unknown, o?: Parameters<typeof apiFetch>[2]) =>
  apiFetch<T>("/api/room", { method: "POST", body: JSON.stringify(body) }, o);

export interface RoomConfigInput {
  researchMoves?: number;
  developmentMoves?: number;
  gameLength?: number;
}
type PhaseVersion = { phase: "lobby" | "playing" | "finished"; version: number };

export const createRoom = (config?: RoomConfigInput) =>
  post<PhaseVersion & { room: string; hostToken: string }>({ action: "create", config });

/** Сохранённый token отправляется в каждом join; 404 «Комната не найдена» не повторяется. */
export const joinRoom = (room: string, name: string, token?: string | null) =>
  post<PhaseVersion & { token: string; name: string; reconnected: boolean }>(
    { action: "join", room, name, ...(token ? { token } : {}) },
    { retry404: false },
  );

export const startRoom = (room: string, hostToken: string, config?: RoomConfigInput) =>
  post<PhaseVersion>({ action: "start", room, hostToken, config });

export const finishRoom = (room: string, hostToken: string) =>
  post<PhaseVersion>({ action: "finish", room, hostToken });

export const reportProgress = (
  room: string,
  token: string,
  data: { cycleScores: number[]; finished?: boolean; metric?: import("./analytics").CycleMetric },
  o?: Parameters<typeof apiFetch>[2],
) => post<PhaseVersion>({ action: "report", room, token, ...data }, o);

export const getRoomStatus = (room: string, token?: string, o?: Parameters<typeof apiFetch>[2]) =>
  apiFetch<
    PhaseVersion & { config: { researchMoves: number; developmentMoves: number; gameLength: number }; known: number; total: number | null; rank: number | null; cycles: number | null; metrics: import("./analytics").CycleMetric[] }
  >(
    `/api/room?room=${encodeURIComponent(room)}${token ? `&token=${encodeURIComponent(token)}` : ""}`,
    undefined,
    o,
  );

export const getRoomFull = (room: string, hostToken: string, o?: Parameters<typeof apiFetch>[2]) =>
  apiFetch<PhaseVersion & { room: string; players: unknown[] }>(
    `/api/room?room=${encodeURIComponent(room)}&kind=full&host=${encodeURIComponent(hostToken)}`,
    undefined,
    o,
  );
