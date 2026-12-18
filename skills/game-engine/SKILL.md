---
name: game-engine
description: Change an action type or a rule in the pure TypeScript engine of the tycoon game. Use for command handling, state transitions, rejected actions, and their tests.
---

# Skill: game-engine

Read `docs/game-design.md` first. Do not invent an action type, an item, or a
number to fill it. The current MVP uses Nest services rather than this pure
engine; the engine is reserved for the `/actions` design.

## Rule of the module

The engine is pure. No Prisma, no Nest, no socket, no `Date.now`, no
`Math.random`.

```ts
type EngineState = unknown;              // shape comes from the game design

type EngineInput = {
  state: EngineState;
  command: { type: string; payload: unknown };
  revision: number;
  now: number;                            // passed in, never read inside
};

type EngineResult =
  | { ok: true; state: EngineState; events: EngineEvent[] }
  | { ok: false; code: ErrorCode };
```

Input: state, command, revision, and `now`.
Output: a new state and the list of events, or an error code.
Never mutate the input state. Copy it.

## Steps for a new action type

1. Add the type and its payload to `docs/game-design.md`, with one example.
2. Add the zod schema for the payload in `packages/shared/src/schemas`.
3. Add a failing test in `engine.spec.ts`.
4. Write the case in the engine until the test passes.
5. Add the type to the action list in `docs/api.md`.
6. If the action changes stored data, use `skills/db-schema`.
7. If a number is involved, put it in `docs/constants.md` and in
   `packages/shared/src/constants.ts`.

## Things that must stay true

- The server decides every result. The client never computes an outcome.
- A rejected action changes nothing: same state, same revision, no event.
- The engine returns the whole new state. It does not edit the old one.
- One function per action type, plus one dispatcher table from type to function.
- An unknown type returns `UNKNOWN_ACTION`. A type that the rules reject now
  returns `ACTION_NOT_ALLOWED`.

## Check before you finish

- `engine.spec.ts` passes and covers one accepted case and one rejected case for
  each action type.
- `pnpm typecheck` passes.
