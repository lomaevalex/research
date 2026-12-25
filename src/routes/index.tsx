import { Link, createFileRoute } from "@tanstack/react-router";

import { ThemeSwitcher } from "@/components/ThemeSwitcher";

const MODES = [
  {
    to: "/solo" as const,
    title: "Одиночная тренировка",
    text: "Играйте сами: 3 исследования и 1 разработка в цикле, 20 циклов.",
  },
  {
    to: "/host" as const,
    title: "Игра с ведущим",
    text: "Панель ведущего: QR для входа, четыре графика во время игры и итоги партии.",
  },
];

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hypothesis Research v2.7 — игра про продуктовые гипотезы" },
      {
        name: "description",
        content:
          "Одиночная тренировка или игра с ведущим: исследуйте пространство продуктовых гипотез, релизьте фичи и набирайте очки.",
      },
      { property: "og:title", content: "Hypothesis Research v2.7 — игра про продуктовые гипотезы" },
      {
        property: "og:description",
        content:
          "Одиночная тренировка или игра с ведущим: исследуйте пространство продуктовых гипотез, релизьте фичи и набирайте очки.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-lg">
        <div className="flex items-center justify-between">
          <a
            href="https://productgamer.ru"
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            ← Product Gamer
          </a>
          <ThemeSwitcher />
        </div>
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Hypothesis Research v2.7
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-foreground">Выберите режим</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Игра про исследование и релиз продуктовых гипотез на поле 9×9.
        </p>

        <nav className="mt-8 flex flex-col gap-3">
          {MODES.map((mode) => (
            <Link
              key={mode.to}
              to={mode.to}
              className="group rounded-xl border border-input bg-card p-5 transition-colors hover:border-foreground/20 hover:bg-accent/40"
            >
              <span className="flex items-center justify-between gap-4">
                <span className="text-lg font-semibold text-foreground">{mode.title}</span>
                <span className="text-muted-foreground transition-transform group-hover:translate-x-1">
                  →
                </span>
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{mode.text}</span>
            </Link>
          ))}
        </nav>

        <footer className="mt-10 text-xs text-muted-foreground">Research 2.7</footer>
      </div>
    </main>
  );
}
