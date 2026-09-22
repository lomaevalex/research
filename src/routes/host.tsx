import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { QrCode } from "@/components/QrCode";

type CycleCell = { points: number; total: number };
type PlayerSummary = {
  id: string;
  name: string;
  score: number;
  cycle: number;
  finished: boolean;
  completedCycles: number;
  cycles: (CycleCell | null)[];
};
type FinalPlayerSummary = {
  id: string;
  rank: number;
  name: string;
  score: number;
  completedCycles: number;
  avgPerCompletedCycle: number | null;
};
type HostView = {
  code: string;
  config: { researchMoves: number; developmentMoves: number; gameLength: number };
  started: boolean;
  playerCount: number;
  players: PlayerSummary[];
  summary?: {
    visible: boolean;
    allFinished: boolean;
    playerCount: number;
    scoreMedian: number | null;
    scoreWorstQuartileMean: number | null;
    avgPerCompletedCycleMedian: number | null;
    avgPerCompletedCycleWorstQuartileMean: number | null;
    top: FinalPlayerSummary[];
  };
  hostToken?: string;
  error?: string;
};

const STORAGE_KEY = "research_host_session";

export const Route = createFileRoute("/host")({
  head: () => ({
    meta: [
      { title: "Экран ведущего — Hypothesis Research" },
      {
        name: "description",
        content:
          "Создайте игровую сессию Hypothesis Research, покажите QR-код игрокам и следите за таблицей и графиком очков.",
      },
      { property: "og:title", content: "Экран ведущего — Hypothesis Research" },
      {
        property: "og:description",
        content:
          "Создайте игровую сессию Hypothesis Research, покажите QR-код игрокам и следите за таблицей и графиком очков.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Host,
});

async function post<T>(url: string, body: unknown): Promise<T & { error?: string }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json()) as T & { error?: string };
}

function lineColor(i: number) {
  return `hsl(${Math.round((i * 137.508) % 360)} 70% 45%)`;
}

function Host() {
  const navigate = useNavigate();
  const [code, setCode] = useState<string | null>(null);
  const [hostToken, setHostToken] = useState<string | null>(null);
  const [view, setView] = useState<HostView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [form, setForm] = useState({ researchMoves: 3, developmentMoves: 1, gameLength: 20 });
  const restored = useRef(false);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as { code: string; hostToken: string };
        setCode(parsed.code);
        setHostToken(parsed.hostToken);
        return;
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }
    setBusy(true);
    void post<HostView>("/api/host/create", {}).then((res) => {
      if (res.error || !res.hostToken) setError(res.error ?? "Не удалось создать игру");
      else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ code: res.code, hostToken: res.hostToken }));
        setCode(res.code);
        setHostToken(res.hostToken);
        setView(res);
      }
      setBusy(false);
    });
  }, []);

  // Опрос состояния сессии раз в 1500 мс.
  useEffect(() => {
    if (!code || !hostToken) return;
    let stop = false;
    const tick = () => {
      void post<HostView>("/api/host/state", { code, hostToken }).then((res) => {
        if (stop) return;
        if (res.error) {
          setError(res.error);
          if (res.error.includes("не найдена")) {
            localStorage.removeItem(STORAGE_KEY);
            window.location.reload();
          }
          return;
        }
        setError(null);
        setView(res);
        setForm({
          researchMoves: res.config.researchMoves,
          developmentMoves: res.config.developmentMoves,
          gameLength: res.config.gameLength,
        });
      });
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [code, hostToken]);

  const onSaveConfig = useCallback(
    async (next: typeof form) => {
      setForm(next);
      if (!code || !hostToken) return;
      const res = await post<HostView>("/api/host/state", { code, hostToken, config: next });
      if (res.error) setError(res.error);
      else {
        setError(null);
        setView(res);
      }
    },
    [code, hostToken],
  );

  const onStart = useCallback(async () => {
    if (!code || !hostToken) return;
    setBusy(true);
    const res = await post<HostView>("/api/host/start", { code, hostToken, config: form });
    if (res.error) setError(res.error);
    else {
      setError(null);
      setView(res);
    }
    setBusy(false);
  }, [code, hostToken, form]);

  const onFinish = useCallback(async () => {
    if (!code || !hostToken) return;
    setBusy(true);
    const res = await post<HostView>("/api/host/finish", { code, hostToken });
    if (res.error) setError(res.error);
    else {
      setError(null);
      setView(res);
    }
    setBusy(false);
  }, [code, hostToken]);

  const onNewSession = () => {
    localStorage.removeItem(STORAGE_KEY);
    void navigate({ to: "/" });
  };

  const joinUrl = useMemo(() => {
    if (!code) return "";
    if (typeof window === "undefined") return `/play?s=${code}`;
    return `${window.location.origin}/play?s=${code}`;
  }, [code]);

  const gameLength = view?.config.gameLength ?? form.gameLength;
  const players = view?.players ?? [];
  const summary = view?.summary;
  const showSummary = Boolean(summary?.visible);

  const chartData = useMemo(() => {
    return Array.from({ length: gameLength }, (_, i) => {
      const row: Record<string, number | null> = { cycle: i + 1 };
      for (const p of players) row[p.name] = p.cycles[i]?.total ?? null;
      return row;
    });
  }, [players, gameLength]);

  if (!code || !hostToken) {
    return (
      <main className="min-h-screen bg-background px-4 py-10">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Экран ведущего</h1>
          <p className="text-sm text-muted-foreground">Создаём игровую сессию…</p>
          {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}
        </div>
      </main>
    );
  }

  if (!view?.started) {
    return (
      <main className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Игра {code}</h1>
              <p className="text-sm text-muted-foreground">Ожидание игроков</p>
            </div>
            <button
              type="button"
              onClick={onNewSession}
              className="h-10 rounded-lg border border-input bg-card px-3 text-xs font-semibold text-muted-foreground"
            >
              ← К выбору режима
            </button>
          </header>

          <div className="grid gap-6 md:grid-cols-[260px_1fr]">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-input bg-card p-4">
              <QrCode value={joinUrl} />
              <a href={joinUrl} className="break-all text-center text-xs text-muted-foreground underline">
                {joinUrl}
              </a>
            </div>

            <div className="flex flex-col gap-4">
              <ConfigForm value={form} onChange={(next) => void onSaveConfig(next)} />
              <div className="rounded-2xl border border-input bg-card p-4">
                <p className="text-sm font-semibold text-foreground">
                  Игроков: {view?.playerCount ?? 0}
                </p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {players.map((p) => (
                    <li
                      key={p.id}
                      className="rounded-full bg-muted px-3 py-1 text-sm font-medium text-foreground"
                    >
                      {p.name}
                    </li>
                  ))}
                </ul>
                {players.length === 0 ? (
                  <p className="mt-2 text-xs text-muted-foreground">Пока никто не подключился.</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => void onStart()}
                disabled={busy || players.length === 0}
                className="h-12 w-full rounded-lg bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
              >
                Старт игры
              </button>
              {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}
            </div>
          </div>
        </div>
      </main>
    );
  }

  const visible = players.filter((p) => !hidden.has(p.id));

  return (
    <main className="min-h-screen w-full bg-background px-3 py-4">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Игра {code} · {players.length} игроков
          </h1>
          <p className="text-xs text-muted-foreground">
            Циклов {gameLength} · исследований {view.config.researchMoves} · разработок{" "}
            {view.config.developmentMoves}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void onFinish()}
            disabled={busy || showSummary || players.length === 0}
            className="h-9 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {showSummary ? "Итоги подведены" : "Подвести итоги"}
          </button>
          <button
            type="button"
            onClick={onNewSession}
            className="h-9 rounded-lg border border-input bg-card px-3 text-xs font-semibold text-muted-foreground"
          >
            ← К выбору режима
          </button>
        </div>
      </header>

      <section className="rounded-xl border border-input bg-card p-3">
        <div className="h-[38vh] min-h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="cycle" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={40} />
              <Tooltip content={<ScoreTooltip />} />
              {visible.map((p) => (
                <Line
                  key={p.id}
                  type="monotone"
                  dataKey={p.name}
                  stroke={lineColor(players.indexOf(p))}
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {players.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                setHidden((prev) => {
                  const next = new Set(prev);
                  if (next.has(p.id)) next.delete(p.id);
                  else next.add(p.id);
                  return next;
                })
              }
              className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${
                hidden.has(p.id) ? "border-input text-muted-foreground opacity-50" : "border-input text-foreground"
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: lineColor(i) }} />
              {p.name}
            </button>
          ))}
        </div>
      </section>

      {summary?.visible ? <FinalSummary summary={summary} /> : null}

      <section className="mt-4 w-full overflow-x-auto rounded-xl border border-input bg-card">
        <table className="w-full min-w-max border-collapse text-xs tabular-nums">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-card px-2 py-1 text-left font-semibold text-muted-foreground">
                Цикл
              </th>
              {players.map((p) => (
                <th
                  key={p.id}
                  className={`min-w-[84px] px-2 py-1 text-center font-semibold ${
                    p.finished ? "bg-emerald-50" : ""
                  }`}
                >
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: gameLength }, (_, i) => (
              <tr key={i} className="border-t border-border">
                <td className="sticky left-0 z-10 bg-card px-2 py-1 font-semibold text-muted-foreground">
                  {i + 1}
                </td>
                {players.map((p) => {
                  const cell = p.cycles[i] ?? null;
                  return (
                    <td
                      key={p.id}
                      className={`px-2 py-1 text-center ${p.finished ? "bg-emerald-50" : ""}`}
                    >
                      {cell ? (
                        <span>
                          <span
                            className={
                              cell.points > 0
                                ? "font-semibold text-emerald-700"
                                : cell.points < 0
                                  ? "font-semibold text-destructive"
                                  : "font-semibold text-foreground"
                            }
                          >
                            {cell.points > 0 ? `+${cell.points}` : cell.points}
                          </span>{" "}
                          <span className="text-[10px] text-muted-foreground">({cell.total})</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">·</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border">
              <td className="sticky left-0 z-10 bg-card px-2 py-1 font-bold text-foreground">Итог</td>
              {players.map((p) => (
                <td
                  key={p.id}
                  className={`px-2 py-1 text-center font-bold ${p.finished ? "bg-emerald-50" : ""}`}
                >
                  {p.score}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </section>

      <section className="mt-6 flex flex-col items-center gap-2 pb-6">
        <p className="text-xs text-muted-foreground">Опоздавшие игроки могут подключиться:</p>
        <QrCode value={joinUrl} size={140} />
        <a href={joinUrl} className="text-xs text-muted-foreground underline">
          {joinUrl}
        </a>
      </section>
    </main>
  );
}

function formatMetric(value: number | null, digits = 0) {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

function FinalSummary({ summary }: { summary: NonNullable<HostView["summary"]> }) {
  return (
    <section className="mt-4 overflow-auto rounded-xl border border-input bg-card">
      <div className="border-b border-input px-4 py-3">
        <p className="text-sm font-semibold text-foreground">Финальные итоги игры</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {summary.allFinished ? "Все игроки завершили игру." : "Итоги по текущему состоянию игроков."}
        </p>
      </div>
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b border-input">
            <th className="px-4 py-2 font-medium">Место</th>
            <th className="px-4 py-2 font-medium">Игрок</th>
            <th className="px-4 py-2 text-right font-medium">Очки</th>
            <th className="px-4 py-2 text-right font-medium">Очки/цикл</th>
          </tr>
        </thead>
        <tbody>
          {summary.top.map((player) => (
            <tr key={player.id} className="border-b border-input/50">
              <td className="px-4 py-2 font-semibold tabular-nums text-foreground">{player.rank}</td>
              <td className="px-4 py-2 font-semibold text-foreground">{player.name}</td>
              <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">
                <MetricComparison
                  player={player.score}
                  median={summary.scoreMedian}
                  lowerQuartile={summary.scoreWorstQuartileMean}
                  digits={1}
                />
              </td>
              <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">
                <MetricComparison
                  player={player.avgPerCompletedCycle}
                  median={summary.avgPerCompletedCycleMedian}
                  lowerQuartile={summary.avgPerCompletedCycleWorstQuartileMean}
                  digits={2}
                />
              </td>
            </tr>
          ))}
          {summary.top.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-4 text-sm text-muted-foreground">
                Результатов пока нет.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </section>
  );
}

function MetricComparison({
  player,
  median,
  lowerQuartile,
  digits,
}: {
  player: number | null;
  median: number | null;
  lowerQuartile: number | null;
  digits: number;
}) {
  return (
    <span aria-label="Игрок / медиана / среднее нижней четверти">
      <strong className="text-emerald-700">{formatMetric(player, digits)}</strong>
      <span className="text-foreground"> / {formatMetric(median, digits)} / </span>
      <span className="font-semibold text-destructive">{formatMetric(lowerQuartile, digits)}</span>
    </span>
  );
}

/**
 * Подсказка графика: при 30 игроках стандартный список не помещается на экран,
 * поэтому показываем игроков в несколько колонок, по убыванию очков.
 */
function ScoreTooltip(props: {
  active?: boolean;
  label?: string | number;
  payload?: { name?: string; value?: number | string | null; color?: string }[];
}) {
  const { active, label, payload } = props;
  if (!active || !payload || payload.length === 0) return null;
  const rows = payload
    .filter((item) => typeof item.value === "number")
    .map((item) => ({ name: item.name ?? "", value: item.value as number, color: item.color }))
    .sort((a, b) => b.value - a.value);
  if (rows.length === 0) return null;

  const columns = rows.length > 16 ? "grid-cols-3" : rows.length > 8 ? "grid-cols-2" : "grid-cols-1";

  return (
    <div className="max-w-[92vw] rounded-lg border border-input bg-card/95 p-2 shadow-lg backdrop-blur">
      <p className="mb-1 text-xs font-semibold text-foreground">Цикл {label}</p>
      <div className={`grid gap-x-3 gap-y-0.5 text-[11px] tabular-nums ${columns}`}>
        {rows.map((row) => (
          <div key={row.name} className="flex items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
            <span className="max-w-[9rem] truncate text-muted-foreground">{row.name}</span>
            <span className="ml-auto font-semibold text-foreground">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfigForm({
  value,
  onChange,
}: {
  value: { researchMoves: number; developmentMoves: number; gameLength: number };
  onChange: (next: { researchMoves: number; developmentMoves: number; gameLength: number }) => void;
}) {
  const field = (
    label: string,
    key: keyof typeof value,
    min: number,
    max: number,
    hint: string,
  ) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-foreground">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) })}
        className="h-10 rounded-lg border border-input bg-card px-3 text-sm"
      />
      <span className="text-[11px] text-muted-foreground">{hint}</span>
    </label>
  );

  return (
    <div className="grid gap-3 rounded-2xl border border-input bg-card p-4 sm:grid-cols-3">
      {field("Исследований в цикле", "researchMoves", 0, 9, "0–9")}
      {field("Разработок в цикле", "developmentMoves", 0, 9, "0–9")}
      {field("Циклов в игре", "gameLength", 15, 40, "15–40")}
    </div>
  );
}
