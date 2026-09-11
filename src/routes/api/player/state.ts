import { createFileRoute } from "@tanstack/react-router";

import { toPublicState } from "@/lib/game-store";
import { HostError, playerRanking, requirePlayer } from "@/lib/multiplayer-store";

export const Route = createFileRoute("/api/player/state")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as { code?: string; token?: string };
        try {
          const { session, player } = requirePlayer(body.code, body.token);
          return Response.json(
            {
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
