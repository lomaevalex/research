import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { GameBoard } from "@/components/GameBoard";

type JoinResponse = {
  token?: string;
  displayName?: string;
  started?: boolean;
  error?: string;
};

export const Route = createFileRoute("/play")({
  validateSearch: (search: Record<string, unknown>) => ({
    s: typeof search["s"] === "string" ? search["s"].toUpperCase() : "",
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

async function post<T>(url: string, body: unknown): Promise<T & { error?: string }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await res.json()) as T & { error?: string };
}

function Play() {
  const navigate = useNavigate();
  const { s } = Route.useSearch();
  const [code, setCode] = useState(s);
  const [codeInput, setCodeInput] = useState("");
  const [name, setName] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const restored = useRef(false);

  const storageKey = code ? `research_mp_${code}` : null;

  // Восстановление игрока после перезагрузки телефона.
  useEffect(() => {
    if (!storageKey || restored.current) return;
    restored.current = true;
    const saved = localStorage.getItem(storageKey);
    if (!saved) return;
    void post<JoinResponse>("/api/player/join", { code, token: saved }).then((res) => {
      if (res.error || !res.token) {
        localStorage.removeItem(storageKey);
        return;
      }
      setToken(res.token);
      setDisplayName(res.displayName ?? null);
      setStarted(Boolean(res.started));
    });
  }, [storageKey, code]);

  // Ожидание старта: опрос сервера раз в 1500 мс.
  useEffect(() => {
    if (!token || !code || started) return;
    const id = setInterval(() => {
      void post<JoinResponse>("/api/player/state", { code, token }).then((res) => {
        if (res.started) setStarted(true);
      });
    }, 1500);
    return () => clearInterval(id);
  }, [token, code, started]);

  const onJoin = useCallback(async () => {
    if (!code || busy) return;
    setBusy(true);
    setError(null);
    const res = await post<JoinResponse>("/api/player/join", { code, name });
    if (res.error || !res.token) {
      setError(res.error ?? "Не удалось войти в игру");
    } else {
      localStorage.setItem(`research_mp_${code}`, res.token);
      setToken(res.token);
      setDisplayName(res.displayName ?? null);
      setStarted(Boolean(res.started));
    }
    setBusy(false);
  }, [code, name, busy]);

  const onExit = useCallback(() => {
    if (storageKey) localStorage.removeItem(storageKey);
    setToken(null);
    setDisplayName(null);
    setStarted(false);
    void navigate({ to: "/" });
  }, [navigate, storageKey]);

  if (!code) {
    return (
      <Shell title="Вход в игру">
        <p className="text-sm text-muted-foreground">Введите код игры с экрана ведущего.</p>
        <input
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
          placeholder="Например, K7T4M"
          className="h-12 w-full rounded-lg border border-input bg-card px-3 text-lg font-bold tracking-widest"
        />
        <button
          type="button"
          onClick={() => setCode(codeInput.trim())}
          disabled={codeInput.trim().length < 3}
          className="h-12 w-full rounded-lg bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
        >
          Продолжить
        </button>
      </Shell>
    );
  }

  if (!token) {
    return (
      <Shell title="Вход в игру">
        <p className="text-sm text-muted-foreground">Игра {code}. Как вас зовут?</p>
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
      </Shell>
    );
  }

  if (!started) {
    return (
      <Shell title="Ждём старта">
        <p className="text-sm text-muted-foreground">
          Вы вошли как <span className="font-semibold text-foreground">{displayName}</span>. Ведущий
          скоро запустит игру — эта страница обновится сама.
        </p>
        <div className="h-2 w-full animate-pulse rounded-full bg-muted" />
      </Shell>
    );
  }

  return (
    <main className="min-h-screen bg-background px-1 py-4 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <header className="px-2">
          <h1 className="text-xl font-bold tracking-tight text-foreground">{displayName}</h1>
          <p className="text-xs text-muted-foreground">Игра {code} · версия 4</p>
        </header>
        <GameBoard multiplayer={{ code, token }} />
        <button
          type="button"
          onClick={onExit}
          className="mx-2 mt-2 h-11 rounded-lg border border-input bg-card text-sm font-semibold text-muted-foreground"
        >
          Выйти
        </button>
      </div>
    </main>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {children}
      </div>
    </main>
  );
}
