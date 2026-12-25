<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Project rules

> Do not rewrite or delete the rules in this section unless the user asks for it directly.

### Requirements live in docs/
- `docs/` is the source of truth for requirements. Before changing behaviour, read the matching file in `docs/requirements/` and `docs/modes.md`.
- Handle every remark in the same commit as its code:
  1. Requirements: new → new ID `RS-<AREA>-NNN`; changed → edit in place; removed → mark «Отменено в vX.Y»; never reuse an ID; state the modes and «Дано / Когда / Тогда» criteria.
  2. `docs/CHANGELOG.md`: a new version listing the affected requirement IDs.
  3. Tests: engine and API logic → an automated test with the requirement ID in its name; layout and animation → a manual check in `docs/test-plan.md`; update the coverage there.
  4. `docs/qa-brief.md`: when a manual case is added, changed or removed, update the brief in the same commit — testers and browser agents read only that file. Every scenario has a «Вход» block (mode, room, player profiles, game number and phase) and a «Выход» block (the state it leaves). When a case is added or changed, check that it joins its neighbours. Statuses (one definition everywhere in the brief): FAIL → a confirmed violation of a game rule; «дефект брифа» → wrong instruction or expectation; «не выполнен» → screen not reached or a random-dependent part did not occur; «ограничение стенда» → tool, network or environment failure; «нужна проверка человеком» → physical device or subjective judgement; «вне прогона» → optional case deliberately skipped.
     Brief checklist on every change: (a) each «Выход» equals the next «Вход», optional/deferred scenarios have a fallback path; (b) steps name concrete cells/values and the number of successful moves, never «any cell»; (c) random-dependent results are checked as they occurred, the unchecked part is «не выполнен»; (d) save the state before a before/after check, count time from a named event, place timed cases right after it, clear an input before typing; (e) objective checks are separate from subjective/physical ones, which are marked [человек]; (f)–(i) timing, recovery, mixed checks and notation: see `docs/AGENTS.md`.
  5. ADR in `docs/decisions/` only for a decision with a trade-off or risk, never for cosmetics.
  6. `docs/modes.md` when the change does not apply to every mode; `docs/discrepancies.md`: close the item or add one.
- A purely visual change with no behaviour change needs only the CHANGELOG entry.
- Rules below cover code structure only; behaviour is specified in `docs/` and not repeated here.

### Code structure
- Game math is pure functions in `src/lib/board.ts`, `game.ts`, `game-store.ts`, `local-game.ts` and `analytics.ts`, with no React and no network; components only render and call them (ADR-0005).
- `/solo` and `/play` share one rules engine (`src/components/GameBoard.tsx` + `src/lib/game-store.ts`); never fork the rules per mode (ADR-0005).
- The game runs on the player's device; the server gets only cycle scores, the finished flag and the four aggregate metrics, never board values, intervals or history (ADR-0005, ADR-0011).
- Game randomness (board, intervals) goes through one random source, the seeded PRNG in `src/lib/prng.ts` (since v2.4); only network jitter may call `Math.random()` directly (ADR-0015).
- The room store is `src/lib/rooms.server.ts`: an in-memory `Map` on `globalThis.__devRooms`, never cleared as a whole, cleaned by TTL only; no database, no WebSocket, one server instance (ADR-0006).
- The only API route is `src/routes/api/room.ts`; all client calls go through `src/lib/api.ts`, which owns polling intervals, 429 back-off and the reconnect window (ADR-0007).
- A player is identified by id and token only; never look up, merge or mark a player by name (ADR-0008).
- Late players join through the same `join` action; no separate late-join route or screen (ADR-0009).
- The host is one route, `src/routes/host.tsx`, switching on room phase; no role-choice screen and no separate setup page (ADR-0010).
- Host charts live in `src/components/HostAnalytics.tsx` and read only the aggregate snapshots from the room state (ADR-0011).
- Rank, median and worst-quartile mean are deterministic functions shared by the host and player result screens (ADR-0012).
- Deploy target is Amvera as a Node server: Nitro `node-server`, `npm start` → `.output/server/index.mjs`, `0.0.0.0:${PORT:-3000}`, `.npmrc` with `legacy-peer-deps=true`, config in `amvera.yaml` only (ADR-0013).
- Every change to the project bumps the minor version by one in all places at once: «Research X.Y» footers and «Hypothesis Research vX.Y» labels and home title in `src/routes/index.tsx`, `host.tsx`, `play.tsx`, `solo.tsx` (ADR-0014).
- `/debug` is a service screen outside the navigation standard; do not link it from the home page or add game logic to it (ADR-0016).
- Tests sit next to the code as `src/lib/*.test.ts` and run with `npm test`.
