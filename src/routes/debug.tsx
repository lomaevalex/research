import { Link, createFileRoute } from "@tanstack/react-router";

import { ResearchBoard } from "@/components/ResearchBoard";

export const Route = createFileRoute("/debug")({
  head: () => ({
    meta: [
      { title: "Отладка поля — Hypothesis Research" },
      {
        name: "description",
        content:
          "Отладочный режим Hypothesis Research: генерация поля 9 × 9, статистика значений и проверка валидности.",
      },
      { property: "og:title", content: "Отладка поля — Hypothesis Research" },
      {
        property: "og:description",
        content:
          "Отладочный режим Hypothesis Research: генерация поля 9 × 9, статистика значений и проверка валидности.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DebugPage,
});

function DebugPage() {
  return (
    <main className="min-h-screen bg-background px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Отладка поля
          </h1>
          <p className="text-sm text-muted-foreground">
            Генерация и проверка поля 9 × 9 без игровой логики.{" "}
            <Link to="/" className="font-semibold underline">
              К игре
            </Link>
          </p>
        </header>

        <ResearchBoard />
      </div>
    </main>
  );
}
