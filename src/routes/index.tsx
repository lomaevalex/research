import { Link, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Hypothesis Research — игра про продуктовые гипотезы" },
      {
        name: "description",
        content:
          "Одиночная тренировка или игра с ведущим: исследуйте пространство продуктовых гипотез, релизьте фичи и набирайте очки.",
      },
      { property: "og:title", content: "Hypothesis Research — игра про продуктовые гипотезы" },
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
    <main className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Hypothesis Research</h1>
          <p className="text-sm text-muted-foreground">
            Исследуйте поле гипотез, релизьте лучшие и набирайте очки
          </p>
        </header>

        <Link
          to="/solo"
          className="rounded-2xl border-2 border-amber-300 bg-amber-50/40 p-5 transition-colors hover:bg-amber-50"
        >
          <p className="text-lg font-bold text-foreground">Одиночная тренировка</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Играйте сами: 3 исследования и 1 разработка в цикле, 20 циклов.
          </p>
        </Link>

        <Link
          to="/host"
          className="rounded-2xl border-2 border-sky-400 bg-sky-50/40 p-5 transition-colors hover:bg-sky-50"
        >
          <p className="text-lg font-bold text-foreground">Игра с ведущим</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Создайте сессию, покажите QR-код, следите за таблицей и графиком игроков.
          </p>
        </Link>

        <p className="text-xs text-muted-foreground">
          Игрокам отдельная ссылка не нужна — они заходят по QR-коду с экрана ведущего.
        </p>
      </div>
    </main>
  );
}
