# create-bunstack

A composable CLI for scaffolding production-ready **Bun + Turborepo** full-stack TypeScript monorepos with end-to-end type safety.

🌐 **Website & Interactive Stack Builder:** [sohamshirke473.github.io/create-bunstack](https://sohamshirke473.github.io/create-bunstack/)

> [!NOTE]
> This codebase was generated using AI.

## Quickstart

Run interactively with Bun:

```bash
bunx create-bunstack
```

Or using `bun create`:

```bash
bun create bunstack my-app
```

### Non-Interactive Usage

Accept the opinionated defaults (`Vite + TanStack Router + shadcn/ui + Hono + PostgreSQL/Drizzle + Better Auth + Biome + Docker`):

```bash
bunx create-bunstack my-app --yes
```

Customize every layer with flags:

```bash
bunx create-bunstack my-app \
  --bundler bun \
  --router react-router \
  --api elysia \
  --database mongodb \
  --orm mongoose \
  --auth clerk \
  --linter oxlint \
  --deploy docker \
  --yes
```

Minimal starter without a database, auth, or shadcn/ui:

```bash
bunx create-bunstack my-minimal-app \
  --database none \
  --auth none \
  --no-shadcn \
  --no-deploy \
  --yes
```

## Stack Options

### Fixed Defaults

Every scaffolded workspace ships with:

| Layer                     | Technology                                                            |
| ------------------------- | --------------------------------------------------------------------- |
| Runtime & Package Manager | **Bun**                                                               |
| Monorepo Orchestration    | **Turborepo**                                                         |
| Language                  | **TypeScript** (strict mode, shared root `tsconfig.base.json`)        |
| Validation                | **Zod** (`@workspace/shared`)                                         |
| Data Fetching & RPC       | **TanStack Query** + end-to-end typed RPC client (`hc` / Eden Treaty) |

### Configurable Layers

| Layer              | Options                                                                                                   | Default                  | Planned            |
| ------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------ |
| Frontend Bundler   | `vite`, `bun`                                                                                             | `vite`                   | —                  |
| Frontend Router    | `tanstack-router`, `react-router`                                                                         | `tanstack-router`        | —                  |
| UI Components      | `packages/ui` (**shadcn/ui** Base UI + Tailwind CSS v4), `--no-shadcn` (Plain CSS)                        | `--shadcn`               | —                  |
| API & Typed RPC    | `hono` (`hc` RPC), `elysia` (Eden Treaty)                                                                 | `hono`                   | —                  |
| Database & ORM     | `postgresql` + `drizzle`, `sqlite` + `drizzle` (`bun:sqlite`), `mongodb` + `mongoose`, `none` (in-memory) | `postgresql` + `drizzle` | Prisma 7           |
| Authentication     | `better-auth`, `clerk`, `none`                                                                            | `better-auth`            | —                  |
| Linter & Formatter | `biome`, `oxlint` (Oxlint + Oxfmt), `eslint` (ESLint + Prettier)                                          | `biome`                  | —                  |
| Deployment         | `docker`, `--no-deploy`                                                                                   | `docker`                 | Vercel, Cloudflare |

## CLI Flags

```text
Usage: create-bunstack [options] [project-name]
```

| Flag                         | Description                                   | Values / Default                                |
| ---------------------------- | --------------------------------------------- | ----------------------------------------------- |
| `[project-name]`             | Name of the project directory to create       | Prompted (`my-bunstack-app` with `--yes`)       |
| `--bundler <bundler>`        | Frontend bundler                              | `vite` \| `bun`                                 |
| `--router <router>`          | Frontend router                               | `tanstack-router` \| `react-router`             |
| `--api <framework>`          | Backend API framework                         | `hono` \| `elysia`                              |
| `--database <db>`            | Database engine                               | `postgresql` \| `sqlite` \| `mongodb` \| `none` |
| `--orm <orm>`                | ORM / ODM (must match database)               | `drizzle` \| `mongoose` \| `none`               |
| `--auth <provider>`          | Authentication provider                       | `better-auth` \| `clerk` \| `none`              |
| `--linter <linter>`          | Linter & formatter                            | `biome` \| `oxlint` \| `eslint`                 |
| `--deploy <targets>`         | Comma-separated deployment targets            | `docker`                                        |
| `--no-deploy`                | Skip deployment configuration                 | —                                               |
| `--shadcn` / `--no-shadcn`   | Include or skip `packages/ui` shadcn/ui setup | Enabled by default                              |
| `--install` / `--no-install` | Run or skip `bun install` after scaffolding   | Enabled by default                              |
| `--git` / `--no-git`         | Initialize or skip git repository             | Enabled by default                              |
| `-y, --yes`                  | Accept defaults and skip interactive prompts  | `false`                                         |
| `--overwrite`                | Overwrite a non-empty target directory        | `false`                                         |

> **Compatibility notes:**
> - `postgresql` and `sqlite` pair with `drizzle`; `mongodb` pairs with `mongoose`; `none` pairs with `none`.
> - `better-auth` requires a database (`postgresql`, `sqlite`, or `mongodb`). Use `clerk` or `none` when `--database none` is selected.

## Generated Monorepo Structure

Configuration lives cleanly at the repository root (`tsconfig.base.json`, `turbo.json`, and root linter/formatter config) with no unnecessary config packages:

```text
my-app/
├── apps/
│   ├── api/                 # Hono or ElysiaJS typed API server
│   └── web/                 # React SPA (Vite or Bun bundler, TanStack or React Router)
├── packages/
│   ├── ui/                  # Shared shadcn/ui (Base UI) components (@workspace/ui)
│   ├── db/                  # Database client, schema & migrations (@workspace/db)
│   ├── auth/                # Better Auth or Clerk setup (@workspace/auth)
│   └── shared/              # Shared Zod schemas & env parser (@workspace/shared)
├── docker-compose.yml       # Local database & full-stack Docker services (when --deploy docker)
├── turbo.json               # Turborepo task pipeline
├── tsconfig.base.json       # Shared strict TypeScript config (no config packages)
├── biome.json               # Root linter/formatter config (or oxlint / eslint config)
├── .env.example             # Typed environment variables template
└── package.json             # Bun workspaces root
```

### Adding shadcn/ui Components

When `--shadcn` is enabled, `packages/ui` is preconfigured with `components.json` so you can add components directly into the shared UI package:

```bash
cd packages/ui
bunx shadcn@latest add dialog dropdown-menu
```

Import them anywhere in `apps/web` from `@workspace/ui/components/*`.

## Docker & Local Development

Inside a scaffolded project:

```bash
cp .env.example .env
bun run db:up        # Start local PostgreSQL or MongoDB container (when database + docker enabled)
bun run dev          # Start web + api workspaces in parallel via Turborepo
```

Common root scripts:

| Command             | Description                                       |
| ------------------- | ------------------------------------------------- |
| `bun run dev`       | Run all workspaces in development mode            |
| `bun run db:up`     | Start local database container via Docker Compose |
| `bun run docker:up` | Build and run the full stack with Docker Compose  |
| `bun run check`     | Run linting and formatting checks across the repo |
| `bun run typecheck` | Type-check all apps and packages via Turborepo    |
| `bun run build`     | Build all workspaces for production               |

## Contributing & Local CLI Development

Clone this repository and install dependencies with Bun (`>= 1.2.0`):

```bash
bun install
```

Run the CLI locally against a temporary directory:

```bash
cd /tmp && bun /path/to/bunstack/src/index.ts my-test-app --yes --no-install --no-git
```

Verify changes before opening a pull request:

```bash
bun test
bun run typecheck
bun run lint
bun run build
```

## License

[MIT](./LICENSE)
