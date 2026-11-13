import { Link, createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { GameBoard } from "@/components/GameBoard";
import { HowToPlay } from "@/components/HowToPlay";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { getRoomStatus, jitter, joinRoom, reportProgress } from "@/lib/api";
import { formatMetric, type CycleMetric } from "@/lib/analytics";
import type { GameConfig } from "@/lib/game";
import type { Session } from "@/lib/game-store";
import { cycleScores, isFinished, sessionMetric } from "@/lib/local-game";

export const Route = createFileRoute("/play")({
  validateSearch: (search: Record<string, unknown>) => ({
    room: typeof search["room"] === "string" ? search["room"].toUpperCase() : "",
  }),
  head: () => ({
    meta: [
      { title: "Вход игрока — Hypothesis Research" },
      {
        name: "description",
        content: "Присоединяйтесь к игре Hypothesis Research с телефона: введите имя и дождитесь старта.",
      },
      { property: "og:title", content: "Вход игрока — Hypothesis Research" },
      {
        property: "og:description",
        content: "Присоединяйтесь к игре Hypothesis Research с телефона: введите имя и дождитесь старта.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Play,
});

type Phase = "lobby" | "playing" | "finished";
type Identity = { token: string; name: string };
type Status = {
  phase: Phase;
  version: number;
  config: GameConfig;
  rank: number | null;
  known: number;
  total: number | null;
  cycles: number | null;
  metrics: CycleMetric[];
};

function Play() {
  const { room } = Route.useSearch();
  if (!room) {
    return (
      <Shell title="Отсканируйте QR-код ведущего">
        <p className="text-sm text-muted-foreground">
          Чтобы войти в игру, откройте ссылку или QR-код с экрана ведущего.
        </p>
      </Shell>
    );
  }
  return <PlayRoom room={room} />;
}

function PlayRoom({ room }: { room: string }) {
  const playerKey = `research-player-${room}`;
  const stateKey = `research-state-${room}`;
  const [ident, setIdent] = useState<Identity | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [offline, setOffline] = useState(false);
  const [lost, setLost] = useState(false);
  const [mine, setMine] = useState<{ score: number; cycle: number; done: boolean; metric: CycleMetric } | null>(null);
  const [metricsOpen, setMetricsOpen] = useState(true);
  const [pollNonce, setPollNonce] = useState(0);
  const lastReport = useRef("");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(playerKey) ?? "null") as Identity | null;
      if (saved?.token) setIdent(saved);
    } catch {
      /* ignore */
    }
    setLoaded(true);
  }, [playerKey]);

  // Опрос статуса: лобби 2–2.5 с, игра 4–5 с, с jitter.
  useEffect(() => {
    if (!ident || lost) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tickFn = async () => {
      const res = await getRoomStatus(room, ident.token, { onOffline: setOffline });
      if (stop) return;
      if (res.ok) {
        setOffline(false);
        setStatus(res.data as Status);
      } else if (res.lost) {
        setLost(true);
        return;
      }
      const playing = res.ok && res.data.phase !== "lobby";
      timer = setTimeout(tickFn, playing ? jitter(4500, 500) : jitter(2250, 400));
    };
    void tickFn();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [ident, room, lost, pollNonce]);

  const onJoin = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await joinRoom(room, name);
    if (res.ok) {
      const id = { token: res.data.token, name: res.data.name };
      localStorage.setItem(playerKey, JSON.stringify(id));
      setIdent(id);
    } else {
      setError(res.status === 404 ? "Комната не найдена" : res.error);
    }
    setBusy(false);
  };

  const onChange = useCallback(
    (s: Session) => {
      const scores = cycleScores(s);
      const done = isFinished(s);
      const metric = sessionMetric(s);
      setMine({ score: s.score, cycle: Math.min(s.cycle, s.config.gameLength), done, metric });
      if (!ident) return;
      const key = `${scores.join(",")}|${done}|${JSON.stringify(metric)}`;
      if (key === lastReport.current) return;
      lastReport.current = key;
      void reportProgress(room, ident.token, { cycleScores: scores, finished: done, metric }, { onOffline: setOffline }).then(
        (res) => {
          if (res.ok) {
            setStatus((prev) => (prev ? { ...prev, ...res.data } : prev));
            setPollNonce((n) => n + 1);
          }
        },
      );
    },
    [ident, room],
  );

  if (!loaded) return <Shell title="Загрузка…" />;

  if (lost) {
    return (
      <Shell title="Связь потеряна">
        <p className="text-sm text-muted-foreground">
          Сервер долго не отвечает. Ваш прогресс сохранён на телефоне.
        </p>
        <button
          type="button"
          onClick={() => {
            setLost(false);
            setOffline(false);
          }}
          className="h-12 w-full rounded-lg bg-primary text-base font-bold text-primary-foreground"
        >
          Переподключиться
        </button>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← На главную
        </Link>
      </Shell>
    );
  }

  if (!ident) {
    return (
      <Shell title="Вход в игру">
        <p className="text-sm text-muted-foreground">Комната {room}. Как вас зовут?</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Имя"
          maxLength={24}
          className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base"
        />
        <button
          type="button"
          onClick={() => void onJoin()}
          disabled={name.trim().length < 1 || busy}
          className="h-12 w-full rounded-lg bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
        >
          Присоединиться
        </button>
        {error ? <p className="text-sm font-semibold text-destructive">{error}</p> : null}
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← На главную
        </Link>
      </Shell>
    );
  }

  if (!status || status.phase === "lobby") {
    return (
      <Shell title="Ждём старта">
        <p className="text-sm text-muted-foreground">
          Вы вошли как <span className="font-semibold text-foreground">{ident.name}</span>. Ведущий скоро
          запустит игру — страница обновится сама.
        </p>
        <div className="h-2 w-full animate-pulse rounded-full bg-muted" />
        {offline ? <OfflineBadge /> : null}
        <HowToPlay />
      </Shell>
    );
  }

  const roomFinished = status.phase === "finished";
  const gameOver = roomFinished || Boolean(mine?.done);
  const finalMetric = status.metrics.length
    ? status.metrics.reduce((latest, metric) => (metric.cycle > latest.cycle ? metric : latest))
    : mine?.metric ?? null;
  const finalScore = status.total ?? mine?.score ?? 0;
  const completedCycles = status.cycles ?? 0;

  return (
    <main className="min-h-screen bg-background px-1 py-3 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
        <header className="sticky top-0 z-20 rounded-xl border border-input bg-card/95 px-3 py-2 backdrop-blur">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMetricsOpen((v) => !v)}
              className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
            >
              <span className="truncate text-base font-bold text-foreground">{ident.name}</span>
              <span className="flex items-center gap-3 text-sm tabular-nums">
                <span className="font-bold text-foreground">{finalScore}</span>
                {status.rank ? <span className="text-muted-foreground">#{status.rank}</span> : null}
                <span className="text-muted-foreground">{metricsOpen ? "▴" : "▾"}</span>
              </span>
            </button>
            <ThemeSwitcher />
          </div>
          {metricsOpen ? (
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Комната {room} · цикл {roomFinished ? (status.cycles ?? status.config.gameLength) : (mine?.cycle ?? status.cycles ?? 1)}/{status.config.gameLength} · место{" "}
                {status.rank ?? "—"} из {status.known}
              </span>
              <HowToPlay />
            </div>
          ) : null}
          {offline ? <OfflineBadge /> : null}
        </header>

        {gameOver ? (
          <section className="rounded-xl border border-input bg-card p-4">
            <p className="text-lg font-bold text-foreground">Ваши итоги</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Прибыль: <span className="font-bold text-success tabular-nums">{finalScore}</span>
              {status.rank ? (
                <>
                  {" "}
                  · место <span className="font-bold text-foreground tabular-nums">{status.rank}</span> из{" "}
                  {status.known}
                </>
              ) : null}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-2">
              <FinalMetric label="Очки за цикл" value={completedCycles ? finalScore / completedCycles : 0} />
              <FinalMetric label="Исследовано сегментов" value={finalMetric?.researched ?? 1} />
              <FinalMetric label="Средний спрос на фичу" value={finalMetric?.demand ?? 0} />
              <FinalMetric label="Исследовательских ходов" value={finalMetric?.researchCost ?? 0} />
            </dl>
            <Link
              to="/"
              className="mt-3 inline-flex h-11 items-center rounded-lg border border-input bg-background px-4 text-sm font-semibold text-foreground"
            >
              ← На главную
            </Link>
          </section>
        ) : null}

        {!roomFinished ? (
          <GameBoard
            persistKey={stateKey}
            config={status.config}
            locked={Boolean(mine?.done)}
            onChange={onChange}
          />
        ) : null}
        <footer className="px-2 text-xs text-muted-foreground">Research 2.1</footer>
      </div>
    </main>
  );
}

function FinalMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted/60 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">{formatMetric(value)}</dd>
    </div>
  );
}

function OfflineBadge() {
  return (
    <p className="mt-2 rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground">
      Переподключение… прогресс сохранён
    </p>
  );
}

function Shell({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-xs text-muted-foreground hover:text-foreground">
            ← На главную
          </Link>
          <ThemeSwitcher />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {children}
        <footer className="mt-6 text-xs text-muted-foreground">Research 2.1</footer>
      </div>
    </main>
  );
}
