import { createFileRoute } from "@tanstack/react-router";

import {
  HostError,
  hostView,
  requireHost,
  startHostSession,
  updateHostConfig,
} from "@/lib/multiplayer-store";

export const Route = createFileRoute("/api/host/start")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          code?: string;
          hostToken?: string;
          config?: { researchMoves?: number; developmentMoves?: number; gameLength?: number };
        };
        try {
          const session = requireHost(body.code, body.hostToken);
          if (body.config) {
            updateHostConfig(session, {
              ...(body.config.researchMoves !== undefined
                ? { researchMoves: Number(body.config.researchMoves) }
                : {}),
              ...(body.config.developmentMoves !== undefined
                ? { developmentMoves: Number(body.config.developmentMoves) }
                : {}),
              ...(body.config.gameLength !== undefined ? { gameLength: Number(body.config.gameLength) } : {}),
            });
          }
          startHostSession(session);
          return Response.json(hostView(session), { headers: { "cache-control": "no-store" } });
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
