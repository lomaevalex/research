import { createFileRoute } from "@tanstack/react-router";

import { MoveError, release, toPublicState } from "@/lib/game-store";
import { HostError, playerRanking, requirePlayer } from "@/lib/multiplayer-store";

/** Подтверждение разработческого хода: разработка, удаление или повторная разработка. */
export const Route = createFileRoute("/api/player/release")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          code?: string;
          token?: string;
          index?: number;
          moveSeq?: number;
        };
        try {
          const { session, player } = requirePlayer(body.code, body.token);
          if (!session.started) throw new HostError("Игра ещё не началась");
          try {
            release(player.game, Number(body.index), Number(body.moveSeq));
          } catch (error) {
            if (error instanceof MoveError) {
              return Response.json(
                {
                  error: error.message,
                  state: { ...toPublicState(player.game), ...playerRanking(session, player) },
                },
                { status: 400, headers: { "cache-control": "no-store" } },
              );
            }
            throw error;
          }
          return Response.json(
            {
              started: true,
              displayName: player.displayName,
              state: { ...toPublicState(player.game), ...playerRanking(session, player) },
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
