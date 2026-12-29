import type { ProjectContext } from "../../core/context.ts";

export function buildApiTsConfig(): string {
  return `${JSON.stringify(
    {
      extends: "../../tsconfig.base.json",
      compilerOptions: {
        types: ["bun"],
      },
      include: ["src"],
    },
    null,
    2,
  )}\n`;
}

export function buildApiEnvFile(ctx: ProjectContext): string {
  const fields: string[] = [
    `  PORT: z.coerce.number().int().positive().default(3001),`,
    `  CORS_ORIGIN: z.string().default("http://localhost:3000"),`,
    `  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),`,
  ];

  if (ctx.config.database !== "none") {
    fields.push(`  DATABASE_URL: z.string().min(1),`);
  }

  for (const field of ctx.getApiEnvFields()) {
    fields.push(`  ${field.key}: ${field.zodExpr},`);
  }

  return `import { parseEnv } from "@workspace/shared";
import { z } from "zod";

const apiEnvSchema = z.object({
${fields.join("\n")}
});

const rawEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

export const apiEnv = parseEnv(apiEnvSchema, rawEnv);
export type ApiEnv = typeof apiEnv;
`;
}

export function buildInMemoryStoreFile(): string {
  return `import type { CreateItemInput, Item } from "@workspace/shared";

const items: Item[] = [];

export async function checkDbHealth(): Promise<{
  status: "disabled";
  latencyMs?: number;
  error?: string;
}> {
  return { status: "disabled" };
}

export async function listItems(): Promise<Item[]> {
  return [...items];
}

export async function createItem(input: CreateItemInput): Promise<Item> {
  const item: Item = {
    id: crypto.randomUUID(),
    title: input.title,
    completed: false,
    createdAt: new Date().toISOString(),
  };
  items.unshift(item);
  return item;
}
`;
}

export function setupApiPackage(ctx: ProjectContext): void {
  const hasDb = ctx.config.database !== "none";

  ctx.ensurePackage("apps/api", {
    name: "@workspace/api",
    version: "0.1.0",
    private: true,
    type: "module",
  });

  ctx.addExport("apps/api", "./types", "./src/app.ts");

  ctx.addDep("apps/api", "@workspace/shared", "workspace:*");
  ctx.addDep("apps/api", "zod");
  if (hasDb) {
    ctx.addDep("apps/api", "@workspace/db", "workspace:*");
  }

  ctx.addDevDep("apps/api", "typescript");
  ctx.addDevDep("apps/api", "@types/bun");

  ctx.addScript("apps/api", "dev", "bun --env-file=../../.env --watch src/index.ts");
  ctx.addScript("apps/api", "build", "bun build src/index.ts --outdir dist --target bun");
  ctx.addScript("apps/api", "start", "bun --env-file=../../.env run dist/index.js");
  ctx.addScript("apps/api", "typecheck", "tsc --noEmit");
  ctx.addScript("apps/api", "clean", "rm -rf dist");

  ctx.addEnvVar({
    key: "PORT",
    defaultValue: "3001",
    scope: "api",
    comment: "API server port",
  });
  ctx.addEnvVar({
    key: "CORS_ORIGIN",
    defaultValue: "http://localhost:3000",
    scope: "api",
    comment: "Allowed web origin for CORS",
  });
  ctx.addEnvVar({
    key: "NODE_ENV",
    defaultValue: "development",
    scope: "api",
  });

  ctx.writeFile("apps/api/tsconfig.json", buildApiTsConfig());
  ctx.writeFile("apps/api/src/env.ts", buildApiEnvFile(ctx));
  if (!hasDb) {
    ctx.writeFile("apps/api/src/store.ts", buildInMemoryStoreFile());
  }
}
