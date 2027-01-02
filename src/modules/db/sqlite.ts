import type { ScaffoldModule } from "../../core/types.ts";

export const sqliteDbModule: ScaffoldModule = {
  id: "db-sqlite",
  name: "Database (SQLite + Drizzle ORM via bun:sqlite)",
  phase: "db",
  when: (c) => c.database === "sqlite" && c.orm === "drizzle",
  apply(ctx) {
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
    ctx.addDep("packages/db", "@workspace/shared", "workspace:*");

    ctx.addDevDep("packages/db", "drizzle-kit");
    ctx.addDevDep("packages/db", "@libsql/client");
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
      defaultValue: "data/local.db",
      scope: "api",
      required: true,
      comment: "SQLite database file path (resolved relative to repo root)",
    });
    ctx.addTurboGlobalEnv("DATABASE_URL");

    ctx.appendFile(".gitignore", "\n# SQLite\ndata/*.db\ndata/*.db-wal\ndata/*.db-shm\n");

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
      `import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { defineConfig } from "drizzle-kit";

const repoRoot = decodeURIComponent(new URL("../../", import.meta.url).pathname).replace(
  /^\\/([A-Za-z]:)/,
  "$1",
);

function resolveSqlitePath(rawUrl: string | undefined): string {
  const value = (rawUrl ?? "").trim() || "data/local.db";
  const stripped = value.startsWith("file:") ? value.slice("file:".length) : value;
  if (stripped === ":memory:") {
    return stripped;
  }
  const resolved = isAbsolute(stripped) ? stripped : resolve(repoRoot, stripped);
  mkdirSync(dirname(resolved), { recursive: true });
  return resolved;
}

export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: {
    url: resolveSqlitePath(process.env.DATABASE_URL),
  },
});
`,
    );

    ctx.writeFile(
      "packages/db/src/schema/items.ts",
      `import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const items = sqliteTable("items", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  title: text("title").notNull(),
  completed: integer("completed", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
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
      `import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";

const repoRoot = decodeURIComponent(new URL("../../../", import.meta.url).pathname).replace(
  /^\\/([A-Za-z]:)/,
  "$1",
);

const rawEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

function resolveSqlitePath(rawUrl: string | undefined): string {
  const value = (rawUrl ?? "").trim() || "data/local.db";
  const stripped = value.startsWith("file:") ? value.slice("file:".length) : value;
  if (stripped === ":memory:") {
    return stripped;
  }
  const resolved = isAbsolute(stripped) ? stripped : resolve(repoRoot, stripped);
  mkdirSync(dirname(resolved), { recursive: true });
  return resolved;
}

const dbPath = resolveSqlitePath(rawEnv.DATABASE_URL);

export const sqlite = new Database(dbPath, { create: true });
sqlite.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

export const db = drizzle(sqlite, { schema });

export { sql };
`,
    );

    ctx.writeFile(
      "packages/db/src/index.ts",
      `import type { CreateItemInput, Item } from "@workspace/shared";
import { desc } from "drizzle-orm";
import { db, sql, sqlite } from "./client";
import * as schema from "./schema";
import { items } from "./schema";

export { db, schema, sql, sqlite };
export * from "./schema";

export async function closeDb(): Promise<void> {
  sqlite.close();
}

export async function checkDbHealth(): Promise<{
  status: "connected" | "disconnected";
  latencyMs: number;
  error?: string;
}> {
  const start = performance.now();
  try {
    sqlite.query("SELECT 1").get();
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

    ctx.addNextStep("bun run db:push (creates SQLite database and applies Drizzle schema)");
  },
};
