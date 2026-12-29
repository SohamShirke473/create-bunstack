import type { ScaffoldModule } from "../../core/types.ts";

export const drizzleDbModule: ScaffoldModule = {
  id: "db-drizzle",
  name: "Database (PostgreSQL + Drizzle ORM)",
  phase: "db",
  when: (c) => c.database === "postgresql" && c.orm === "drizzle",
  apply(ctx) {
    const dbName = ctx.config.projectName.replaceAll("-", "_");

    ctx.ensurePackage("packages/db", {
      name: "@workspace/db",
      version: "0.1.0",
      private: true,
      type: "module",
      exports: {
        ".": "./src/index.ts",
        "./schema": "./src/schema/index.ts",
      },
    });

    ctx.addDep("packages/db", "drizzle-orm");
    ctx.addDep("packages/db", "postgres");
    ctx.addDep("packages/db", "@workspace/shared", "workspace:*");

    ctx.addDevDep("packages/db", "drizzle-kit");
    ctx.addDevDep("packages/db", "typescript");
    ctx.addDevDep("packages/db", "@types/bun");

    ctx.addScript(
      "packages/db",
      "db:generate",
      "bun --env-file=../../.env --bun drizzle-kit generate",
    );
    ctx.addScript(
      "packages/db",
      "db:migrate",
      "bun --env-file=../../.env --bun drizzle-kit migrate",
    );
    ctx.addScript("packages/db", "db:push", "bun --env-file=../../.env --bun drizzle-kit push");
    ctx.addScript("packages/db", "db:studio", "bun --env-file=../../.env --bun drizzle-kit studio");
    ctx.addScript("packages/db", "typecheck", "tsc --noEmit");

    ctx.addScript("", "db:generate", "bun --filter @workspace/db db:generate");
    ctx.addScript("", "db:migrate", "bun --filter @workspace/db db:migrate");
    ctx.addScript("", "db:push", "bun --filter @workspace/db db:push");
    ctx.addScript("", "db:studio", "bun --filter @workspace/db db:studio");

    ctx.addEnvVar({
      key: "DATABASE_URL",
      defaultValue: `postgres://postgres:postgres@localhost:5432/${dbName}`,
      scope: "api",
      required: true,
      comment: "PostgreSQL connection string",
    });
    ctx.addTurboGlobalEnv("DATABASE_URL");

    ctx.writeFile(
      "packages/db/tsconfig.json",
      `${JSON.stringify(
        {
          extends: "../../tsconfig.base.json",
          compilerOptions: {
            types: ["bun"],
          },
          include: ["src", "drizzle.config.ts"],
        },
        null,
        2,
      )}\n`,
    );

    ctx.writeFile(
      "packages/db/drizzle.config.ts",
      `import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
`,
    );

    ctx.writeFile(
      "packages/db/src/schema/items.ts",
      `import { boolean, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const items = pgTable("items", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  completed: boolean("completed").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
`,
    );

    ctx.writeFile(
      "packages/db/src/schema/index.ts",
      `export * from "./items";
`,
    );

    ctx.writeFile(
      "packages/db/src/client.ts",
      `import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const rawEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const connectionString = rawEnv.DATABASE_URL ?? "";

export const queryClient = postgres(connectionString);
export const db = drizzle(queryClient, { schema });

export { sql };
`,
    );

    ctx.writeFile(
      "packages/db/src/index.ts",
      `import type { CreateItemInput, Item } from "@workspace/shared";
import { desc } from "drizzle-orm";
import { db, queryClient, sql } from "./client";
import * as schema from "./schema";
import { items } from "./schema";

export { db, queryClient, schema, sql };
export * from "./schema";

export async function closeDb(): Promise<void> {
  await queryClient.end();
}

export async function checkDbHealth(): Promise<{
  status: "connected" | "disconnected";
  latencyMs: number;
  error?: string;
}> {
  const start = performance.now();
  try {
    await db.execute(sql\`SELECT 1\`);
    return {
      status: "connected",
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      status: "disconnected",
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function listItems(): Promise<Item[]> {
  const rows = await db.select().from(items).orderBy(desc(items.createdAt));
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    completed: row.completed,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function createItem(input: CreateItemInput): Promise<Item> {
  const rows = await db
    .insert(items)
    .values({
      title: input.title,
    })
    .returning();

  const row = rows[0];
  if (!row) {
    throw new Error("Failed to create item.");
  }

  return {
    id: row.id,
    title: row.title,
    completed: row.completed,
    createdAt: row.createdAt.toISOString(),
  };
}
`,
    );

    ctx.addNextStep("Push the Drizzle schema to PostgreSQL: bun run db:push");
  },
};
