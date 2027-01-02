import type { ScaffoldModule } from "../../core/types.ts";
import type { ProjectConfig } from "../../schema.ts";

function formatDatabaseChoice(config: ProjectConfig): string {
  if (config.database === "none") {
    return "None";
  }
  const dbLabel =
    config.database === "postgresql"
      ? "PostgreSQL"
      : config.database === "sqlite"
        ? "SQLite"
        : "MongoDB";
  const ormLabel = config.orm === "drizzle" ? "Drizzle" : "Mongoose";
  return `${dbLabel} (${ormLabel})`;
}

function buildReadme(config: ProjectConfig): string {
  const stackRows: Array<[string, string]> = [
    ["Runtime & Package Manager", "Bun"],
    ["Monorepo", "Turborepo"],
    ["Frontend Bundler", config.bundler],
    ["Router", config.router],
    ["UI Components", config.shadcn ? "Tailwind CSS + shadcn/ui" : "Plain CSS"],
    ["API Framework", config.api],
    ["Database & ORM", formatDatabaseChoice(config)],
    ["Auth", config.auth],
    ["Linter", config.linter],
    ["Deploy", config.deploy.length > 0 ? config.deploy.join(", ") : "None"],
  ];

  const tableLines = [
    "| Layer | Choice |",
    "| --- | --- |",
    ...stackRows.map(([layer, choice]) => `| ${layer} | ${choice} |`),
  ].join("\n");

  const workspaceLines = [
    "- `apps/web` — Frontend application",
    "- `apps/api` — Backend API server",
    "- `packages/shared` — Shared Zod schemas and environment parser (`@workspace/shared`)",
  ];

  if (config.database !== "none") {
    workspaceLines.push("- `packages/db` — Database schema and client (`@workspace/db`)");
  }

  if (config.auth !== "none") {
    workspaceLines.push("- `packages/auth` — Authentication configuration (`@workspace/auth`)");
  }

  return `# ${config.projectName}

Scaffolded with \`create-bunstack\`.

## Stack

${tableLines}

## Workspaces

${workspaceLines.join("\n")}

## Getting Started

\`\`\`bash
cp .env.example .env
bun install
bun run dev
\`\`\`

## Commands

| Command | Description |
| --- | --- |
| \`bun run dev\` | Start all workspaces in development mode |
| \`bun run build\` | Build all workspaces |
| \`bun run typecheck\` | Type-check all workspaces |
| \`bun run clean\` | Clean build artifacts across workspaces |
`;
}

const TSCONFIG_BASE = {
  compilerOptions: {
    target: "ESNext",
    module: "ESNext",
    moduleResolution: "Bundler",
    lib: ["ESNext"],
    strict: true,
    skipLibCheck: true,
    noUncheckedIndexedAccess: true,
    isolatedModules: true,
    esModuleInterop: true,
    resolveJsonModule: true,
    verbatimModuleSyntax: true,
    noEmit: true,
  },
};

const ROOT_TSCONFIG = {
  extends: "./tsconfig.base.json",
  compilerOptions: {
    types: ["bun"],
  },
};

const SHARED_TSCONFIG = {
  extends: "../../tsconfig.base.json",
  include: ["src"],
};

const GITIGNORE = `node_modules
dist
.turbo
.env
.env.local
.DS_Store
*.log
`;

const SHARED_SCHEMAS_TS = `import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  timestamp: z.string(),
  database: z.object({
    status: z.enum(["connected", "disconnected", "disabled"]),
    latencyMs: z.number().optional(),
  }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const itemSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(200),
  completed: z.boolean(),
  createdAt: z.string(),
});

export type Item = z.infer<typeof itemSchema>;

export const createItemInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
});

export type CreateItemInput = z.infer<typeof createItemInputSchema>;
`;

const SHARED_ENV_TS = `import type { z } from "zod";

export function parseEnv<T extends z.ZodType>(
  schema: T,
  rawEnv: Record<string, string | undefined>,
): z.infer<T> {
  const result = schema.safeParse(rawEnv);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const key = issue.path.length > 0 ? issue.path.join(".") : "<root>";
        return \`  - \${key}: \${issue.message}\`;
      })
      .join("\\n");
    throw new Error(\`Invalid environment variables:\\n\${details}\`);
  }
  return result.data;
}
`;

const SHARED_INDEX_TS = `export * from "./env";
export * from "./schemas";
`;

export const baseModule: ScaffoldModule = {
  id: "base",
  name: "Base Monorepo (Bun + Turborepo + Shared Zod)",
  phase: "base",
  when: () => true,
  apply(ctx) {
    // Root monorepo package.json
    ctx.ensurePackage("", {
      name: ctx.config.projectName,
      private: true,
      type: "module",
      workspaces: ["apps/*", "packages/*"],
      packageManager: "bun@1.5.0",
    });

    ctx.addDevDep("", "turbo");
    ctx.addDevDep("", "typescript");
    ctx.addDevDep("", "@types/bun");

    ctx.addScript("", "dev", "turbo run dev");
    ctx.addScript("", "build", "turbo run build");
    ctx.addScript("", "typecheck", "turbo run typecheck");
    ctx.addScript("", "clean", "turbo run clean");

    // Base Turborepo tasks
    ctx.addTurboTask("build", { dependsOn: ["^build"], outputs: ["dist/**"] });
    ctx.addTurboTask("typecheck", { dependsOn: ["^typecheck"] });
    ctx.addTurboTask("dev", { cache: false, persistent: true });
    ctx.addTurboTask("clean", { cache: false });

    // Root configuration and documentation
    ctx.writeFile("tsconfig.base.json", `${JSON.stringify(TSCONFIG_BASE, null, 2)}\n`);
    ctx.writeFile("tsconfig.json", `${JSON.stringify(ROOT_TSCONFIG, null, 2)}\n`);
    ctx.writeFile(".gitignore", GITIGNORE);
    ctx.writeFile("README.md", buildReadme(ctx.config));

    // Shared workspace package (@workspace/shared)
    ctx.ensurePackage("packages/shared", {
      name: "@workspace/shared",
      version: "0.1.0",
      private: true,
      type: "module",
    });

    ctx.addExport("packages/shared", ".", "./src/index.ts");
    ctx.addExport("packages/shared", "./env", "./src/env.ts");
    ctx.addDep("packages/shared", "zod");
    ctx.addDevDep("packages/shared", "typescript");
    ctx.addScript("packages/shared", "typecheck", "tsc --noEmit");

    ctx.writeFile("packages/shared/tsconfig.json", `${JSON.stringify(SHARED_TSCONFIG, null, 2)}\n`);
    ctx.writeFile("packages/shared/src/schemas.ts", SHARED_SCHEMAS_TS);
    ctx.writeFile("packages/shared/src/env.ts", SHARED_ENV_TS);
    ctx.writeFile("packages/shared/src/index.ts", SHARED_INDEX_TS);

    // Next steps
    ctx.addNextStep("cp .env.example .env");
    ctx.addNextStep("bun run dev");
  },
};
