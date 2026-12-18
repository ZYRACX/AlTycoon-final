---
name: web-ui
description: Build or change a screen, component, or client-side interaction in the React app (apps/web). Use for new pages, shadcn components, forms, socket listeners, and query hooks.
---

# Skill: web-ui

Applies to `apps/web`. Read `agent.md` and `docs/architecture.md` first.

## Before you start

1. Find the nearest page in `apps/web/src/pages`. Match its structure.
2. Check `apps/web/src/components/ui` for an existing shadcn component.
   Install a new one only if it is missing:

   ```
   cd apps/web && pnpm dlx shadcn@latest add <component>
   ```

3. Find the zod schema in `@tycoon/shared`. If the input has no schema, add it
   there first, not in the page.

## Layout rules

- `pages/` composes. It renders a feature and a skeleton. No `fetch`, no socket.
- `features/<name>/` owns:
  - `api.ts` — query and mutation functions that call `lib/api.ts`
  - `queries.ts` — `useQuery` / `useMutation` wrappers with `queryKey`
  - `use<Feature>Socket.ts` — socket listeners for this feature
  - `components/` — feature-only components
- `components/ui/` is generated. Do not edit. Project variants go in
  `components/`.

## Code rules

- TypeScript strict. No `any`. No non-null `!` on data from the server.
- Server state only through TanStack Query. Do not copy server data into
  `useState`. Mirror only the value the user is typing.
- Every number, limit, or timeout comes from `@tycoon/shared/constants`.
- Use shadcn `Button`, `Input`, `Card`, `Dialog`, `Badge`, `Skeleton`,
  `Sonner` (toast). Do not build a second button.
- Colors come from CSS variables (`bg-background`, `text-muted-foreground`).
  Do not write hex values in a component.
- Layout spacing: use Tailwind scale values. Keep one spacing rhythm per page.
- Loading: skeleton that matches the final shape. Error: one toast plus a
  retry button. Empty: short sentence, no illustration.
- Forms: `react-hook-form` + `zodResolver` with the shared schema. Show errors
  under the field. Disable submit while `isPending`.

## Socket rules

- One socket per tab, created in `lib/socket.ts`.
- Apply a `state:patch` or `state:full` event by writing to the `["state"]`
  query cache (`queryClient.setQueryData`), not to local state.
- Show a reconnect banner when the socket is disconnected. Do not block input.
- Full rules: `docs/client-server.md` §4 and `docs/api.md` §7.

## Accessibility

- Each input has a label or `aria-label`.
- A value that changes after an action is announced with `aria-live="polite"`.
- Keyboard: Enter submits the form. Escape closes a dialog.
- All colors meet 4.5:1 contrast for text.

## Check before you finish

- `pnpm --filter web typecheck` passes.
- Open the page and look at it. Report what you saw. If you did not view it,
  say so.
