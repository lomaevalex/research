import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  createRoom,
  finishRoom,
  getRoomFull,
  getRoomStatus,
  jitter,
  startRoom,
  type RoomConfigInput,
} from "@/lib/api";

type Phase = "lobby" | "playing" | "finished";
type Player = {
  id: string;
  name: string;
  cycleScores: number[];
  total: number;
  finished: boolean;
  colorIndex: number | null;
  rank: number;
};
type Full = {
  room: string;
  phase: Phase;
  version: number;
  config: Required<RoomConfigInput>;
  players: Player[];
};

const SESSION_KEY = "research-active-host";
const PALETTE = [
  "#16a34a", "#2563eb", "#dc2626", "#ea580c", "#9333ea",
  "#0891b2", "#db2777", "#65a30d", "#0f766e", "#b45309",
];

export const Route = createFileRoute("/host")({
  validateSearch: (search: Record<string, unknown>) => ({
    room: typeof search["room"] === "string" ? search["room"].toUpperCase() : "",
  }),
  head: () => ({
    meta: [
      { title: "Экран ведущего — Hypothesis Research" },
      {
        name: "description",
        content:
          "Создайте комнату Hypothesis Research, покажите QR-код игрокам и следите за графиком и таблицей лидеров.",
      },
      { property: "og:title", content: "Экран ведущего — Hypothesis Research" },
      {
        property: "og:description",
        content:
          "Создайте комнату Hypothesis Research, покажите QR-код игрокам и следите за графиком и таблицей лидеров.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Host,
});

type HostSession = { room: string; hostToken: string };

function parseSession(raw: string | null): HostSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<HostSession>;
    return typeof value.room === "string" && typeof value.hostToken === "string"
      ? { room: value.room, hostToken: value.hostToken }
      : null;
  } catch {
    return null;
  }
}

function saveSession(room: string, hostToken: string) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ room, hostToken }));
  localStorage.setItem(`research-host-${room}`, hostToken);
}

function readSession(): HostSession | null {
  return parseSession(localStorage.getItem(SESSION_KEY));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

function publicOrigin() {
  const env = import.meta.env["VITE_PUBLIC_ORIGIN"] as string | undefined;
  return env || window.location.origin;
}

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const worstQuartileMean = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const part = s.slice(0, Math.max(1, Math.ceil(s.length / 4)));
  return part.reduce((a, b) => a + b, 0) / part.length;
};
const fmt = (v: number | null) => (v === null ? "—" : Number.isInteger(v) ? String(v) : v.toFixed(1));

function Host() {
  const navigate = useNavigate();
  const { room } = Route.useSearch();
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [noAccess, setNoAccess] = useState(false);
  const [full, setFull] = useState<Full | null>(null);
  const [offline, setOffline] = useState(false);
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ researchMoves: 3, developmentMoves: 1, gameLength: 20 });
  const [nonce, setNonce] = useState(0);
  const creating = useRef(false);

  const newGame = useCallback(async () => {
    if (creating.current) return;
    creating.current = true;
    const res = await createRoom(form);
    creating.current = false;
    if (!res.ok) {
      setError(res.error);
      return;
    }
    saveSession(res.data.room, res.data.hostToken);
    setFull(null);
    void navigate({ to: "/host", search: { room: res.data.room }, replace: true });
  }, [form, navigate]);

  // Привязка к комнате из URL, восстановление из localStorage или создание новой.
  useEffect(() => {
    if (!room) {
      const saved = readSession();
      if (saved?.room) void navigate({ to: "/host", search: { room: saved.room }, replace: true });
      else void newGame();
      return;
    }
    const saved = readSession();
    const token =
      localStorage.getItem(`research-host-${room}`) ?? (saved?.room === room ? saved.hostToken : null);
    if (token) {
      setHostToken(token);
      setNoAccess(false);
      saveSession(room, token);
    } else setNoAccess(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  // Опрос: лёгкий статус каждые 2–3 с, полный state только при смене version.
  useEffect(() => {
    if (!room || !hostToken || lost) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let version = -1;
    const tick = async () => {
      const st = await getRoomStatus(room, undefined, { onOffline: setOffline });
      if (stop) return;
      if (st.ok) {
        setOffline(false);
        if (st.data.version !== version) {
          const f = await getRoomFull(room, hostToken, { onOffline: setOffline });
          if (stop) return;
          if (f.ok) {
            version = f.data.version;
            setFull(f.data as unknown as Full);
          }
        }
      } else if (st.lost) {
        setLost(true);
        return;
      }
      timer = setTimeout(tick, jitter(2500, 500));
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [room, hostToken, lost, nonce]);

  useEffect(() => {
    if (full?.phase !== "playing") return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [full?.phase]);

  const onStart = async () => {
    if (!hostToken || busy) return;
    setBusy(true);
    const res = await startRoom(room, hostToken, form);
    if (!res.ok) setError(res.error);
    setBusy(false);
    setNonce((n) => n + 1);
  };

  const onFinish = async () => {
    if (!hostToken || busy) return;
    setBusy(true);
    const res = await finishRoom(room, hostToken);
    if (!res.ok) setError(res.error);
    setBusy(false);
    setNonce((n) => n + 1);
  };

  if (noAccess) {
    return (
      <Centered>
        <h1 className="text-2xl font-bold text-foreground">Нет доступа к комнате {room}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Эта комната создана в другой вкладке или браузере.
        </p>
        <div className="mt-6 flex gap-2">
          <Link to="/" onClick={clearSession} className="rounded-lg border border-input px-4 py-2 text-sm font-semibold">
            ← На главную
          </Link>
          <button
            type="button"
            onClick={() => void newGame()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Новая игра
          </button>
        </div>
      </Centered>
    );
  }

  if (lost && full) {
    return (
      <Centered>
        <h1 className="text-2xl font-bold text-foreground">Связь с сервером потеряна</h1>
        <p className="mt-2 text-sm text-muted-foreground">Комната {room} не отвечает.</p>
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setLost(false);
              setOffline(false);
            }}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Переподключиться
          </button>
          <button
            type="button"
            onClick={() => {
              setLost(false);
              setOffline(false);
              void newGame();
            }}
            className="rounded-lg border border-input px-4 py-2 text-sm font-semibold"
          >
            Создать новую игру
          </button>
          <Link to="/" onClick={clearSession} className="rounded-lg border border-input px-4 py-2 text-sm font-semibold">
            ← На главную
          </Link>
        </div>
      </Centered>
    );
  }

  if (!full) {
    if ((offline || lost) && room) {
      return (
        <Centered>
          <p className="text-sm text-muted-foreground">
            Связь с комнатой {room} не установлена (возможно, сервер был перезапущен)
          </p>
          <div className="mt-6 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setLost(false);
                setOffline(false);
                void newGame();
              }}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              Создать новую комнату
            </button>
            <Link to="/" onClick={clearSession} className="rounded-lg border border-input px-4 py-2 text-sm font-semibold">
              ← На главную
            </Link>
          </div>
        </Centered>
      );
    }
    return (
      <Centered>
        <p className="text-sm text-muted-foreground">{error ?? "Подготовка комнаты…"}</p>
      </Centered>
    );
  }

  const joinUrl = `${publicOrigin()}/play?room=${full.room}`;

  if (full.phase === "lobby") {
    return (
      <main className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto w-full max-w-3xl">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link to="/" className="text-xs text-muted-foreground hover:text-foreground">
                ← На главную
              </Link>
              <p className="mt-1 text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                Hypothesis Research · игра с ведущим
              </p>
              <h1 className="mt-1 text-3xl font-bold text-foreground">Сбор игроков</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void onStart()}
                disabled={busy || full.players.length === 0}
                className="h-12 rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground disabled:opacity-40"
              >
                Старт игры
              </button>
              <ThemeSwitcher />
            </div>
          </header>
          {offline ? <OfflineBadge /> : null}

          <section className="mt-8 flex flex-col items-center gap-4 text-center">
            <div className="rounded-xl bg-white p-3 shadow-sm">
              <QRCodeSVG value={joinUrl} size={260} />
            </div>
            <a href={joinUrl} target="_blank" rel="noreferrer" className="break-all text-lg font-semibold text-foreground underline">
              {joinUrl}
            </a>
            <p className="text-sm text-muted-foreground">
              Код комнаты <span className="font-bold tabular-nums text-foreground">{full.room}</span>
            </p>
            <p className="text-6xl font-bold tabular-nums text-foreground">{full.players.length}</p>
            <p className="-mt-3 text-sm text-muted-foreground">участников</p>
          </section>

          <section className="mt-6 grid grid-cols-3 gap-3 rounded-xl border border-input bg-card p-4">
            {(
              [
                ["researchMoves", "Исследований в цикле", 0, 9],
                ["developmentMoves", "Разработок в цикле", 0, 9],
                ["gameLength", "Циклов", 15, 40],
              ] as const
            ).map(([key, label, min, max]) => (
              <label key={key} className="flex flex-col gap-1 text-xs text-muted-foreground">
                {label}
                <input
                  type="number"
                  min={min}
                  max={max}
                  value={form[key]}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, [key]: Math.max(min, Math.min(max, Number(e.target.value) || min)) }))
                  }
                  className="h-10 rounded-lg border border-input bg-background px-2 text-base tabular-nums text-foreground"
                />
              </label>
            ))}
          </section>

          {full.players.length > 0 ? (
            <ul className="mt-6 flex flex-wrap gap-2">
              {full.players.map((p) => (
                <li key={p.id} className="rounded-full border border-input bg-card px-3 py-1 text-sm text-foreground">
                  {p.name}
                </li>
              ))}
            </ul>
          ) : null}
          {error ? <p className="mt-4 text-sm font-semibold text-destructive">{error}</p> : null}
          <footer className="mt-10 text-xs text-muted-foreground">Research 1.7</footer>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto w-full max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              Hypothesis Research · комната {full.room}
            </p>
            <h1 className="mt-1 text-3xl font-bold text-foreground">
              {full.phase === "finished" ? "Итоги игры" : "Игра идёт"}
            </h1>
            <p className="text-sm text-muted-foreground tabular-nums">
              Участников: {full.players.length} · завершили: {full.players.filter((p) => p.finished).length}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {full.phase === "playing" ? (
              <div className="flex items-center gap-2 rounded-xl border border-input bg-card p-2">
                <div className="rounded-lg bg-white p-1">
                  <QRCodeSVG value={joinUrl} size={88} />
                </div>
                <span className="max-w-[7rem] text-xs text-muted-foreground">Вход для опоздавших</span>
              </div>
            ) : null}
            {full.phase === "playing" ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <button
                    type="button"
                    disabled={busy}
                    className="h-11 rounded-xl border border-destructive px-4 text-sm font-semibold text-destructive"
                  >
                    Завершить игру
                  </button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Завершить игру для всех участников?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Игроки больше не смогут делать ходы и увидят итоги партии.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Отмена</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={busy}
                      onClick={() => void onFinish()}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Завершить игру
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : (
              <>
                <Link to="/" className="inline-flex h-11 items-center rounded-xl border border-input px-4 text-sm font-semibold">
                  ← На главную
                </Link>
                <button
                  type="button"
                  onClick={() => void newGame()}
                  className="h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
                >
                  Новая игра
                </button>
              </>
            )}
            <ThemeSwitcher />
          </div>
        </header>
        {offline ? <OfflineBadge /> : null}
        {error ? <p className="mt-2 text-sm font-semibold text-destructive">{error}</p> : null}

        <ScoreChart players={full.players} gameLength={full.config.gameLength} />
        <TopTable players={full.players} />
        <footer className="mt-10 text-xs text-muted-foreground">Research 1.7</footer>
      </div>
    </main>
  );
}

function ScoreChart({ players, gameLength }: { players: Player[]; gameLength: number }) {
  const [focus, setFocus] = useState<string | null>(null);
  const data = useMemo(() => {
    const rows: Record<string, number>[] = [];
    for (let c = 0; c <= gameLength; c++) {
      const row: Record<string, number> = { cycle: c };
      for (const p of players) {
        if (c <= p.cycleScores.length) row[p.id] = p.cycleScores.slice(0, c).reduce((a, b) => a + b, 0);
      }
      rows.push(row);
    }
    return rows;
  }, [players, gameLength]);
  const colored = [...players].sort((a, b) => (a.colorIndex === null ? 0 : 1) - (b.colorIndex === null ? 0 : 1));

  return (
    <section className="mt-6 rounded-xl border border-input bg-card p-4">
      <p className="text-sm font-semibold text-foreground">Динамика очков по циклам</p>
      <div className="mt-3 h-[360px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="cycle" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip
              content={({ active, label }) =>
                active ? (
                  <div className="rounded-md border border-input bg-card px-2 py-1 text-xs">Цикл {label}</div>
                ) : null
              }
            />
            {colored.map((p) => {
              const color = p.colorIndex === null ? "var(--muted-foreground)" : PALETTE[p.colorIndex % PALETTE.length];
              const dim = focus !== null && focus !== p.id;
              return (
                <Line
                  key={p.id}
                  dataKey={p.id}
                  name={p.name}
                  stroke={color}
                  strokeOpacity={dim ? 0.15 : p.colorIndex === null ? 0.45 : 1}
                  strokeWidth={focus === p.id ? 4 : p.colorIndex === null ? 1.5 : 2.5}
                  dot={false}
                  isAnimationActive={false}
                  connectNulls
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {players.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setFocus((f) => (f === p.id ? null : p.id))}
            className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs ${
              focus === p.id ? "border-foreground text-foreground" : "border-input text-muted-foreground"
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor:
                  p.colorIndex === null ? "var(--muted-foreground)" : PALETTE[p.colorIndex % PALETTE.length],
              }}
            />
            {p.name}
          </button>
        ))}
      </div>
    </section>
  );
}

function Bench({ value, med, low }: { value: number | null; med: number | null; low: number | null }) {
  return (
    <span className="tabular-nums">
      <span className="font-bold text-success">{fmt(value)}</span>
      <span className="text-muted-foreground"> / </span>
      <span className="font-semibold text-foreground">{fmt(med)}</span>
      <span className="text-muted-foreground"> / </span>
      <span className="font-semibold text-destructive">{fmt(low)}</span>
    </span>
  );
}

function TopTable({ players }: { players: Player[] }) {
  const sorted = [...players].sort((a, b) => b.total - a.total);
  if (sorted.length === 0) return null;
  const cutoff = sorted[Math.min(9, sorted.length - 1)]!.total;
  const top = sorted.filter((p, i) => i < 10 || p.total === cutoff);
  const totals = players.map((p) => p.total);
  const avgs = players.filter((p) => p.cycleScores.length > 0).map((p) => p.total / p.cycleScores.length);
  const tm = median(totals);
  const tw = worstQuartileMean(totals);
  const am = median(avgs);
  const aw = worstQuartileMean(avgs);

  return (
    <section className="mt-6 rounded-xl border border-input bg-card p-4">
      <p className="text-sm font-semibold text-foreground">Топ-10</p>
      <p className="text-xs text-muted-foreground">игрок / медиана / 25% худших</p>
      <table className="mt-3 w-full text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="py-1 font-medium">Место</th>
            <th className="py-1 font-medium">Игрок</th>
            <th className="py-1 font-medium">Очки</th>
            <th className="py-1 font-medium">Очки за цикл</th>
          </tr>
        </thead>
        <tbody>
          {top.map((p) => (
            <tr key={p.id} className="border-t border-border">
              <td className="py-1.5 font-semibold tabular-nums">{p.rank}</td>
              <td className="py-1.5">{p.name}</td>
              <td className="py-1.5">
                <Bench value={p.total} med={tm} low={tw} />
              </td>
              <td className="py-1.5">
                <Bench value={p.cycleScores.length ? p.total / p.cycleScores.length : null} med={am} low={aw} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function OfflineBadge() {
  return (
    <p className="mt-3 inline-block rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground">
      Переподключение…
    </p>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-background px-4">
      <div className="absolute right-4 top-3">
        <ThemeSwitcher />
      </div>
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
