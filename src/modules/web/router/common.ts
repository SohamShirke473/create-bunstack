import type { ProjectContext } from "../../../core/context.ts";

interface StackPill {
  label: string;
  value: string;
}

interface WorkspaceEntry {
  path: string;
  description: string;
}

function formatDatabaseLabel(ctx: ProjectContext): string {
  const { database, orm } = ctx.config;
  if (database === "none") {
    return "In-memory";
  }
  const dbName =
    database === "postgresql" ? "PostgreSQL" : database === "sqlite" ? "SQLite" : "MongoDB";
  const ormName = orm === "drizzle" ? "Drizzle" : "Mongoose";
  return `${dbName} (${ormName})`;
}

function formatAuthLabel(ctx: ProjectContext): string {
  switch (ctx.config.auth) {
    case "better-auth":
      return "Better Auth";
    case "clerk":
      return "Clerk";
    case "none":
      return "None";
  }
}

function formatLinterLabel(ctx: ProjectContext): string {
  switch (ctx.config.linter) {
    case "biome":
      return "Biome";
    case "oxlint":
      return "Oxlint + Oxfmt";
    case "eslint":
      return "ESLint + Prettier";
  }
}

function getStackPills(ctx: ProjectContext): StackPill[] {
  const { config } = ctx;
  const pills: StackPill[] = [
    { label: "Bundler", value: config.bundler === "vite" ? "Vite" : "Bun" },
    {
      label: "Router",
      value: config.router === "tanstack-router" ? "TanStack Router" : "React Router",
    },
    { label: "API", value: config.api === "hono" ? "Hono RPC" : "Elysia Eden" },
    { label: "DB", value: formatDatabaseLabel(ctx) },
  ];

  if (config.auth !== "none") {
    pills.push({ label: "Auth", value: formatAuthLabel(ctx) });
  }

  return pills;
}

function getArchitectureRows(ctx: ProjectContext): Array<[string, string]> {
  const { config } = ctx;
  return [
    ["Bundler", config.bundler === "vite" ? "Vite" : "Bun"],
    ["Router", config.router === "tanstack-router" ? "TanStack Router" : "React Router"],
    ["UI", config.shadcn ? "shadcn/ui (Base UI) + Tailwind CSS" : "Plain CSS"],
    ["API + RPC", config.api === "hono" ? "Hono (hc RPC client)" : "ElysiaJS (Eden Treaty)"],
    ["Database", formatDatabaseLabel(ctx)],
    ["Auth", formatAuthLabel(ctx)],
    ["Linter", formatLinterLabel(ctx)],
    ["Deploy", config.deploy.length > 0 ? config.deploy.join(", ") : "None"],
  ];
}

function getWorkspaceEntries(ctx: ProjectContext): WorkspaceEntry[] {
  const { config } = ctx;
  const entries: WorkspaceEntry[] = [
    { path: "apps/web", description: "React frontend application" },
    { path: "apps/api", description: "Typed HTTP & RPC API server" },
  ];

  if (config.shadcn) {
    entries.push({ path: "packages/ui", description: "Shared shadcn/ui component library" });
  }

  if (config.database !== "none") {
    entries.push({ path: "packages/db", description: "Database client, schema, and migrations" });
  }

  if (config.auth !== "none") {
    entries.push({ path: "packages/auth", description: "Authentication server & client setup" });
  }

  entries.push({ path: "packages/shared", description: "Shared Zod schemas and env helpers" });

  return entries;
}

function buildShadcnHomeView(ctx: ProjectContext): string {
  const pillsJson = JSON.stringify(getStackPills(ctx), null, 2);

  return `import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";
import { Loader2, Plus, RefreshCw, XCircle } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useCreateItemMutation, useHealthQuery, useItemsQuery } from "../lib/queries";

const STACK_PILLS = ${pillsJson} as const;

export function HomeView() {
  const [title, setTitle] = useState("");
  const healthQuery = useHealthQuery();
  const itemsQuery = useItemsQuery();
  const createItem = useCreateItemMutation();

  const isDegraded = healthQuery.data?.database.status === "disconnected";
  const statusDotClass = healthQuery.isError
    ? "bg-destructive"
    : healthQuery.isPending
      ? "bg-muted-foreground/50"
      : isDegraded
        ? "bg-amber-500"
        : "bg-emerald-500";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      return;
    }
    createItem.mutate(
      { title: trimmed },
      {
        onSuccess: () => {
          setTitle("");
        },
      },
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10">
      <section className="flex flex-col gap-3 border-b border-border/60 pb-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            ${ctx.config.projectName}
          </h1>
          <p className="text-sm text-muted-foreground">
            End-to-end typed Bun + Turborepo monorepo ready for production.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {STACK_PILLS.map((pill) => (
            <Badge
              key={pill.label}
              variant="secondary"
              className="gap-1.5 rounded-md px-2 py-0.5 font-normal"
            >
              <span className="text-muted-foreground">{pill.label}</span>
              <span className="font-medium text-foreground">{pill.value}</span>
            </Badge>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="flex flex-col justify-between">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base">
                <span className={\`size-2 shrink-0 rounded-full \${statusDotClass}\`} />
                System Status
              </CardTitle>
              <CardDescription>Live API and database health check via typed RPC.</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Refresh system status"
              onClick={() => void healthQuery.refetch()}
              disabled={healthQuery.isFetching}
            >
              <RefreshCw className={healthQuery.isFetching ? "size-4 animate-spin" : "size-4"} />
            </Button>
          </CardHeader>

          <CardContent className="text-sm">
            {healthQuery.isPending ? (
              <div className="flex items-center gap-2 py-4 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Checking API health...
              </div>
            ) : healthQuery.isError ? (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-destructive">
                <XCircle className="size-4 shrink-0" />
                <span>
                  {healthQuery.error instanceof Error
                    ? healthQuery.error.message
                    : "Unable to reach API server."}
                </span>
              </div>
            ) : (
              <dl className="divide-y divide-border/70">
                <div className="flex items-center justify-between py-2.5 first:pt-0">
                  <dt className="text-muted-foreground">API</dt>
                  <dd>
                    <Badge variant={isDegraded ? "destructive" : "secondary"}>
                      {isDegraded ? "degraded" : healthQuery.data.status}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-muted-foreground">Database</dt>
                  <dd className="flex items-center gap-2">
                    {healthQuery.data.database.latencyMs !== undefined ? (
                      <span className="font-mono text-xs text-muted-foreground">
                        {healthQuery.data.database.latencyMs}ms
                      </span>
                    ) : null}
                    <Badge variant={isDegraded ? "destructive" : "outline"}>
                      {healthQuery.data.database.status}
                    </Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5 last:pb-0">
                  <dt className="text-muted-foreground">Last checked</dt>
                  <dd className="font-mono text-xs text-muted-foreground">
                    {new Date(healthQuery.data.timestamp).toLocaleTimeString()}
                  </dd>
                </div>
              </dl>
            )}
          </CardContent>

          <CardFooter className="border-t border-border/60 pt-4 text-xs text-muted-foreground">
            GET /api/health
          </CardFooter>
        </Card>

        <Card className="flex flex-col justify-between">
          <div className="flex flex-col gap-6">
            <CardHeader>
              <CardTitle className="text-base">Quick Notes</CardTitle>
              <CardDescription>
                Zod-validated RPC mutations synced with TanStack Query.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <form onSubmit={handleSubmit} className="flex gap-2">
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Write a quick note..."
                  aria-label="Note title"
                  disabled={createItem.isPending}
                />
                <Button type="submit" disabled={createItem.isPending || !title.trim()}>
                  {createItem.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                  Add
                </Button>
              </form>

              {createItem.isError ? (
                <p className="text-xs text-destructive">
                  {createItem.error instanceof Error
                    ? createItem.error.message
                    : "Failed to save note."}
                </p>
              ) : null}

              {itemsQuery.isPending ? (
                <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Loading items...
                </div>
              ) : itemsQuery.isError ? (
                <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
                  <XCircle className="size-4 shrink-0" />
                  <span>
                    {itemsQuery.error instanceof Error
                      ? itemsQuery.error.message
                      : "Failed to load items."}
                  </span>
                </div>
              ) : itemsQuery.data.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
                  <p className="text-sm font-medium text-foreground">No items yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add your first item above to test end-to-end RPC persistence.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border/70 rounded-lg border border-border">
                  {itemsQuery.data.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.title}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <Badge variant={item.completed ? "secondary" : "outline"}>
                        {item.completed ? "Done" : "Open"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </div>

          <CardFooter className="border-t border-border/60 pt-4 text-xs text-muted-foreground">
            {itemsQuery.data
              ? \`\${itemsQuery.data.length} \${itemsQuery.data.length === 1 ? "item" : "items"}\`
              : "GET /api/items"}
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
`;
}

function buildPlainHomeView(ctx: ProjectContext): string {
  const pillsJson = JSON.stringify(getStackPills(ctx), null, 2);

  return `import { type FormEvent, useState } from "react";
import { useCreateItemMutation, useHealthQuery, useItemsQuery } from "../lib/queries";

const STACK_PILLS = ${pillsJson} as const;

export function HomeView() {
  const [title, setTitle] = useState("");
  const healthQuery = useHealthQuery();
  const itemsQuery = useItemsQuery();
  const createItem = useCreateItemMutation();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      return;
    }
    createItem.mutate(
      { title: trimmed },
      {
        onSuccess: () => {
          setTitle("");
        },
      },
    );
  };

  return (
    <div className="page-stack">
      <section>
        <h1 className="page-title">${ctx.config.projectName}</h1>
        <p className="muted mt-sm">
          End-to-end typed Bun + Turborepo monorepo ready for production.
        </p>
        <div className="badge-group">
          {STACK_PILLS.map((pill) => (
            <span key={pill.label} className="badge">
              <span className="muted">{pill.label}:</span> {pill.value}
            </span>
          ))}
        </div>
      </section>

      <div className="stack-grid">
        <section className="card">
          <div className="row">
            <div>
              <h2 className="section-title">System Status</h2>
              <p className="muted">Live API and database health check via typed RPC.</p>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => void healthQuery.refetch()}
              disabled={healthQuery.isFetching}
            >
              {healthQuery.isFetching ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          <div className="mt-md">
            {healthQuery.isPending ? (
              <p className="muted">Checking API health...</p>
            ) : healthQuery.isError ? (
              <p className="badge badge-error">
                {healthQuery.error instanceof Error
                  ? healthQuery.error.message
                  : "Unable to reach API server."}
              </p>
            ) : (
              <div className="card-stack">
                <div className="row">
                  <span className="muted">API</span>
                  <span
                    className={
                      healthQuery.data.database.status === "disconnected"
                        ? "badge badge-error"
                        : "badge badge-ok"
                    }
                  >
                    {healthQuery.data.database.status === "disconnected"
                      ? "degraded"
                      : healthQuery.data.status}
                  </span>
                </div>
                <div className="row">
                  <span className="muted">Database</span>
                  <span
                    className={
                      healthQuery.data.database.status === "disconnected"
                        ? "badge badge-error"
                        : "badge badge-ok"
                    }
                  >
                    {healthQuery.data.database.status}
                    {healthQuery.data.database.latencyMs !== undefined
                      ? \` (\${healthQuery.data.database.latencyMs}ms)\`
                      : ""}
                  </span>
                </div>
                <div className="row">
                  <span className="muted">Last checked</span>
                  <span className="item-meta">
                    {new Date(healthQuery.data.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <h2 className="section-title">Quick Notes</h2>
          <p className="muted">Zod-validated RPC mutations synced with TanStack Query.</p>

          <form onSubmit={handleSubmit} className="form-row">
            <input
              type="text"
              className="input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Write a quick note..."
              aria-label="Note title"
              disabled={createItem.isPending}
            />
            <button type="submit" className="btn" disabled={createItem.isPending || !title.trim()}>
              {createItem.isPending ? "Adding..." : "Add"}
            </button>
          </form>

          {createItem.isError ? (
            <p className="badge badge-error mt-sm">
              {createItem.error instanceof Error
                ? createItem.error.message
                : "Failed to save note."}
            </p>
          ) : null}

          <div className="mt-md">
            {itemsQuery.isPending ? (
              <p className="muted">Loading items...</p>
            ) : itemsQuery.isError ? (
              <p className="badge badge-error">
                {itemsQuery.error instanceof Error
                  ? itemsQuery.error.message
                  : "Failed to load items."}
              </p>
            ) : itemsQuery.data.length === 0 ? (
              <p className="muted">
                No items yet. Add your first item above to test end-to-end RPC persistence.
              </p>
            ) : (
              <ul className="item-list">
                {itemsQuery.data.map((item) => (
                  <li key={item.id} className="item-row">
                    <div>
                      <p className="item-title">{item.title}</p>
                      <p className="item-meta">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className={item.completed ? "badge badge-ok" : "badge"}>
                      {item.completed ? "Done" : "Open"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
`;
}

function buildShadcnAboutView(ctx: ProjectContext): string {
  const rowsJson = JSON.stringify(getArchitectureRows(ctx), null, 2);
  const workspacesJson = JSON.stringify(getWorkspaceEntries(ctx), null, 2);

  return `import { Badge } from "@workspace/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";

const ARCHITECTURE_ROWS = ${rowsJson} as const;
const WORKSPACES = ${workspacesJson} as const;

export function AboutView() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10">
      <section className="space-y-1 border-b border-border/60 pb-6">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Architecture</h1>
        <p className="text-sm text-muted-foreground">
          Selected stack and workspace layout for ${ctx.config.projectName}.
        </p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Stack Overview</CardTitle>
            <CardDescription>Configured layers in this Bun + Turborepo monorepo.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border/70">
              {ARCHITECTURE_ROWS.map(([layer, choice]) => (
                <div key={layer} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <dt className="text-sm text-muted-foreground">{layer}</dt>
                  <dd>
                    <Badge variant="secondary" className="font-normal">
                      {choice}
                    </Badge>
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Workspaces</CardTitle>
            <CardDescription>Apps and internal packages in this repository.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border/70">
              {WORKSPACES.map((workspace) => (
                <li
                  key={workspace.path}
                  className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="font-mono text-sm font-medium text-foreground">
                    {workspace.path}
                  </span>
                  <span className="text-xs text-muted-foreground">{workspace.description}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
`;
}

function buildPlainAboutView(ctx: ProjectContext): string {
  const rowsJson = JSON.stringify(getArchitectureRows(ctx), null, 2);
  const workspacesJson = JSON.stringify(getWorkspaceEntries(ctx), null, 2);

  return `const ARCHITECTURE_ROWS = ${rowsJson} as const;
const WORKSPACES = ${workspacesJson} as const;

export function AboutView() {
  return (
    <div className="page-stack">
      <section>
        <h1 className="page-title">Architecture</h1>
        <p className="muted mt-sm">
          Selected stack and workspace layout for ${ctx.config.projectName}.
        </p>
      </section>

      <div className="stack-grid">
        <section className="card">
          <h2 className="section-title">Stack Overview</h2>
          <p className="muted mt-sm">Configured layers in this Bun + Turborepo monorepo.</p>
          <dl className="item-list mt-md">
            {ARCHITECTURE_ROWS.map(([layer, choice]) => (
              <div key={layer} className="item-row">
                <dt className="muted">{layer}</dt>
                <dd className="badge">{choice}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card">
          <h2 className="section-title">Workspaces</h2>
          <p className="muted mt-sm">Apps and internal packages in this repository.</p>
          <ul className="item-list mt-md">
            {WORKSPACES.map((workspace) => (
              <li key={workspace.path} className="item-row">
                <div>
                  <p className="item-title">{workspace.path}</p>
                  <p className="item-meta">{workspace.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
`;
}

export function writeSharedWebViews(ctx: ProjectContext): void {
  if (ctx.config.shadcn) {
    ctx.writeFile("apps/web/src/components/home-view.tsx", buildShadcnHomeView(ctx));
    ctx.writeFile("apps/web/src/components/about-view.tsx", buildShadcnAboutView(ctx));
  } else {
    ctx.writeFile("apps/web/src/components/home-view.tsx", buildPlainHomeView(ctx));
    ctx.writeFile("apps/web/src/components/about-view.tsx", buildPlainAboutView(ctx));
  }
}

export function getNavHookParts(ctx: ProjectContext): {
  imports: string[];
  rightItems: string[];
} {
  const hooks = ctx.getWebNavHooks();
  const imports: string[] = [];
  const rightItems: string[] = [];

  for (const hook of hooks) {
    if (hook.importLine) {
      imports.push(hook.importLine);
    }
    if (hook.headerRightJsx) {
      rightItems.push(hook.headerRightJsx);
    }
  }

  return { imports, rightItems };
}

export function wrapWithRouterProviders(
  ctx: ProjectContext,
  content: string,
  baseIndent = "  ",
): { imports: string[]; jsx: string } {
  const providers = ctx.getWebProviders().filter((p) => p.insideRouter === true);
  if (providers.length === 0) {
    return { imports: [], jsx: content };
  }

  const imports = providers.map((p) => p.importLine);
  const openLines: string[] = [];
  const closeLines: string[] = [];
  let indent = baseIndent;

  for (const provider of providers) {
    openLines.push(`${indent}${provider.wrapperOpen}`);
    indent += "  ";
  }

  const extraPad = "  ".repeat(providers.length);
  const indentedContent = content
    .split("\n")
    .map((line) => (line.length > 0 ? `${extraPad}${line}` : line))
    .join("\n");

  for (let i = providers.length - 1; i >= 0; i -= 1) {
    const provider = providers[i];
    if (!provider) {
      continue;
    }
    indent = indent.slice(0, -2);
    closeLines.push(`${indent}${provider.wrapperClose}`);
  }

  return {
    imports,
    jsx: [...openLines, indentedContent, ...closeLines].join("\n"),
  };
}

export function buildProviderWrappedMain(
  ctx: ProjectContext,
  routerImport: string,
  routerSetup: string,
  routerElement: string,
): string {
  const providers = ctx.getWebProviders().filter((p) => !p.insideRouter);
  const providerImports = providers.map((p) => p.importLine);

  const importLines = [
    `import "./styles.css";`,
    `import { QueryClientProvider } from "@tanstack/react-query";`,
    `import { StrictMode } from "react";`,
    `import { createRoot } from "react-dom/client";`,
    `import { queryClient } from "./lib/query-client";`,
    routerImport,
    ...providerImports,
  ];

  const innerLines: string[] = [];
  let indent = "    ";

  for (const provider of providers) {
    innerLines.push(`${indent}${provider.wrapperOpen}`);
    indent += "  ";
  }

  innerLines.push(`${indent}<QueryClientProvider client={queryClient}>`);
  innerLines.push(`${indent}  ${routerElement}`);
  innerLines.push(`${indent}</QueryClientProvider>`);

  for (let i = providers.length - 1; i >= 0; i -= 1) {
    const provider = providers[i];
    if (!provider) {
      continue;
    }
    indent = indent.slice(0, -2);
    innerLines.push(`${indent}${provider.wrapperClose}`);
  }

  const setupSection = routerSetup.trim().length > 0 ? `\n${routerSetup.trim()}\n` : "";

  return `${importLines.join("\n")}
${setupSection}
const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root not found.");
}

createRoot(rootElement).render(
  <StrictMode>
${innerLines.join("\n")}
  </StrictMode>,
);
`;
}
