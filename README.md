# Agentic Personas Storefront — Debugging Assessment

Welcome! This is a monorepo storefront application for browsing and purchasing AI-powered "Agentic Personas." The app was recently working, but a series of bugs have been introduced across the stack. Your task is to find and fix them.

## Tech Stack

- **Monorepo**: Turborepo + pnpm workspaces
- **Frontend** (`apps/web`): React 19, TanStack Router, TanStack Query, Tailwind CSS v4
- **Backend** (`apps/api`): Fastify 5, JWT auth, in-memory database
- **Shared** (`packages/shared`): TypeScript types, Zod validation schemas

## Getting Started

```bash
pnpm install
pnpm build
pnpm dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3001

### Configuration

Everything works locally with no configuration. These environment variables override the defaults:

| Variable | App | Default | Purpose |
|---|---|---|---|
| `VITE_API_URL` | web | Port 3001 on the host that served the page | Base URL of the API (read at build time) |
| `PORT` | api | `3001` | Port the API listens on |
| `HOST` | api | `0.0.0.0` | Interface the API binds to |
| `CORS_ORIGIN` | api | Any loopback origin (`localhost`, `127.0.0.1`, `[::1]`, any port) | Comma-separated browser origins allowed to call the API. **Required in production.** |
| `JWT_SECRET` | api | A fixed dev secret | Secret for signing auth tokens. **Required in production.** |
| `DATA_FILE` | api | `apps/api/data/db.json` | JSON file where users, carts, favorites and orders are stored |

To open the app from another device on your network, allow its origin, e.g. `CORS_ORIGIN=http://192.168.1.20:5173 pnpm dev`.

### Data

The API saves users, carts, favorites and orders to `DATA_FILE`, so they survive restarts. The file is created on the first write and is git-ignored. The persona catalog is seed data in `apps/api/src/db.ts` and isn't stored in the file.

To start over with an empty database, stop the API and delete the file:

```bash
rm apps/api/data/db.json
```

The file is meant for one API process at a time. Two processes writing the same file will overwrite each other's changes.

### Testing

```bash
pnpm test        # every package, through Turborepo
pnpm typecheck   # includes the test files
```

Inside a package, `pnpm test:watch` re-runs tests as you edit.

| Package | What's covered | How |
|---|---|---|
| `packages/shared` | Validation schemas | Vitest unit tests |
| `apps/api` | Every route, auth and token checks, cross-user isolation, CORS, config | Vitest with Fastify's `inject`. Each test file gets its own temporary data file, so tests never touch `apps/api/data/db.json` |
| `apps/web` | API client, auth state, components, and each page rendered through the real router | Vitest, jsdom and Testing Library, with `fetch` stubbed per test |

## Your Task

There are bugs scattered throughout the frontend, backend, and shared packages. Some will be immediately obvious (build failures, runtime crashes), while others are more subtle (incorrect behavior, broken features).

Work through the application and fix as many issues as you can. We're evaluating:

- **Debugging approach** — How you identify and isolate problems
- **Code comprehension** — How quickly you orient yourself in an unfamiliar codebase
- **Quality of fixes** — Whether your solutions are correct and clean

Feel free to use any tools or techniques you'd normally use on the job.

## Project Structure

```
apps/
  api/           # Fastify REST API server
  web/           # React SPA
packages/
  shared/        # Shared TypeScript types and Zod schemas
```
