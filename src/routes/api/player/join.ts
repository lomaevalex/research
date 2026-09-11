import { createFileRoute } from "@tanstack/react-router";

import { toPublicState } from "@/lib/game-store";
import {
  HostError,
  getHostSession,
  joinSession,
  playerRanking,
  requirePlayer,
} from "@/lib/multiplayer-store";

export const Route = createFileRoute("/api/player/join")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          code?: string;
          name?: string;
          token?: string;
        };
        try {
          // Повторный вход с тем же токеном — тот же игрок и то же поле.
          if (body.token) {
            const { session, player } = requirePlayer(body.code, body.token);
            return Response.json(
              {
                token: player.token,
                displayName: player.displayName,
                started: session.started,
                config: session.config,
                state: session.started
                  ? { ...toPublicState(player.game), ...playerRanking(session, player) }
                  : null,
              },
              { headers: { "cache-control": "no-store" } },
            );
          }

          const session = getHostSession(body.code);
          const name = String(body.name ?? "").trim();
          if (name.length < 1) throw new HostError("Введите имя");
          const player = joinSession(session, name);
          return Response.json(
            {
              token: player.token,
              displayName: player.displayName,
              started: session.started,
              config: session.config,
              state: session.started
                ? { ...toPublicState(player.game), ...playerRanking(session, player) }
                : null,
            },
            { headers: { "cache-control": "no-store" } },
          );
        } catch (error) {
          if (error instanceof HostError) {
            return Response.json({ error: error.message }, { status: 400 });
          }
          throw error;
        }
      },
    },
  },
});
