# SecureChat

A full-stack secure messaging application with real-time conversations, user search, and unread counts — built with Replit Auth so users sign in with their Replit account.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/messaging-app run dev` — run the frontend (port 25007, proxied at `/`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run typecheck:libs` — build composite libs (run after adding/changing libs)
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string, `SESSION_SECRET` — session signing secret

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 19 + Vite, Wouter (routing), TanStack Query, shadcn/ui, Tailwind CSS
- API: Express 5, Pino logging
- DB: PostgreSQL + Drizzle ORM
- Auth: Replit Auth (OpenID Connect / PKCE)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec at `lib/api-spec/openapi.yaml`)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/db/src/schema/` — DB schema source of truth (`auth.ts` + `messaging.ts`)
- `lib/api-spec/openapi.yaml` — OpenAPI contract (source of truth for API)
- `lib/api-zod/` — generated Zod schemas (from Orval codegen)
- `lib/api-client-react/` — generated React Query hooks (from Orval codegen)
- `lib/replit-auth-web/` — `useAuth()` hook for the frontend
- `artifacts/api-server/src/routes/` — Express route handlers (`auth.ts`, `conversations.ts`, `messages.ts`, `users.ts`)
- `artifacts/messaging-app/src/pages/` — React pages (`home.tsx`, `conversations.tsx`, `conversation-detail.tsx`, `profile.tsx`)

## Architecture decisions

- Contract-first API: OpenAPI spec drives both Zod validation on the server and React Query hooks on the client via Orval codegen.
- Replit Auth handles all authentication — no passwords stored. Sessions via `express-session` with `SESSION_SECRET`.
- `lib/replit-auth-web` is a composite lib exporting `useAuth()` — avoids `import.meta.env` so it compiles as a TS project reference (uses `window.__REPLIT_BASE_URL__` as fallback).
- Messages and conversations are linked via a junction table (`conversation_participants`) to support future group chats.
- CORS is configured with `credentials: true` and the Replit dev domain as origin.

## Product

- **Landing page** — sign-in prompt for unauthenticated users
- **Conversations list** — all active threads with last message preview and unread badge
- **Message thread** — full conversation with send, delete, and mark-as-read
- **User search** — find other users to start a new conversation
- **Profile page** — view and edit display name / bio

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- After adding or changing a `lib/*` package, run `pnpm run typecheck:libs` to rebuild composite declarations before restarting the frontend workflow.
- Do NOT run `pnpm dev` at the workspace root — use `restart_workflow` instead.
- Orval cannot have operations with both path params AND query params sharing the same name — it generates a type collision. Remove query params from such ops (pagination lives in the response body instead).

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See the `replit-auth` skill for auth route details and session configuration
