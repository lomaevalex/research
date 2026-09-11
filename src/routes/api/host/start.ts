import { createFileRoute } from "@tanstack/react-router";

import { HostError, hostView, requireHost, startHostSession } from "@/lib/multiplayer-store";

export const Route = createFileRoute("/api/host/start")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          code?: string;
          hostToken?: string;
        };
        try {
          const session = requireHost(body.code, body.hostToken);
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
