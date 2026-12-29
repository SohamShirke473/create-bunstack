import type { ProjectContext } from "../../core/context.ts";
import type { ScaffoldModule } from "../../core/types.ts";
import { setupApiPackage } from "./common.ts";

function buildHonoAppFile(ctx: ProjectContext): string {
  const hasDb = ctx.config.database !== "none";
  const dataImport = hasDb
    ? `import { checkDbHealth, createItem, listItems } from "@workspace/db";`
    : `import { checkDbHealth, createItem, listItems } from "./store";`;

  const hooks = ctx.getApiSetupHooks();
  const extraImports = hooks.flatMap((h) => h.imports ?? []);
  const extraMiddleware = hooks.flatMap((h) => h.middleware ?? []);
  const extraRoutes = hooks.flatMap((h) => h.routes ?? []);

  const importsBlock = [
    `import { zValidator } from "@hono/zod-validator";`,
    dataImport,
    `import { createItemInputSchema, type HealthResponse } from "@workspace/shared";`,
    `import { Hono } from "hono";`,
    `import { cors } from "hono/cors";`,
    `import { logger } from "hono/logger";`,
    ...extraImports,
    `import { apiEnv } from "./env";`,
  ].join("\n");

  const middlewareChain = extraMiddleware.map((m) => `\n  ${m}`).join("");
  const routesChain = extraRoutes.map((r) => `\n  ${r}`).join("");

  return `${importsBlock}

export const app = new Hono()
  .use("*", logger())
  .use(
    "*",
    cors({
      origin: apiEnv.CORS_ORIGIN,
      credentials: true,
    }),
  )${middlewareChain}
  .onError((err, c) => {
    console.error("[api] Unhandled error:", err);
    const message =
      apiEnv.NODE_ENV === "production"
        ? "Internal Server Error"
        : err instanceof Error
          ? err.message
          : "Internal Server Error";
    return c.json({ error: message }, 500);
  })${routesChain}
  .get("/api/health", async (c) => {
    const dbHealth = await checkDbHealth();
    if (dbHealth.error) {
      console.error("[api] Database health check failed:", dbHealth.error);
    }
    const database: HealthResponse["database"] = {
      status: dbHealth.status,
      ...(dbHealth.latencyMs !== undefined ? { latencyMs: dbHealth.latencyMs } : {}),
    };
    const payload: HealthResponse = {
      status: "ok",
      timestamp: new Date().toISOString(),
      database,
    };
    return c.json(payload, database.status === "disconnected" ? 503 : 200);
  })
  .get("/api/items", async (c) => {
    const items = await listItems();
    return c.json({ items });
  })
  .post("/api/items", zValidator("json", createItemInputSchema), async (c) => {
    const input = c.req.valid("json");
    const item = await createItem(input);
    return c.json({ item }, 201);
  });

export type AppType = typeof app;
`;
}

function buildHonoIndexFile(hasDb: boolean, isMongo: boolean): string {
  const dbImports: string[] = [];
  if (isMongo) {
    dbImports.push("connectDb");
  }
  if (hasDb) {
    dbImports.push("closeDb");
  }

  const dbImportLine =
    dbImports.length > 0 ? `import { ${dbImports.join(", ")} } from "@workspace/db";\n` : "";

  const connectBlock = isMongo
    ? `  try {
    await connectDb();
  } catch (err) {
    console.error("[api] Failed to connect to MongoDB:", err);
    process.exit(1);
  }

`
    : "";

  const closeLine = hasDb ? `    await closeDb();\n` : "";

  return `${dbImportLine}import { app } from "./app";
import { apiEnv } from "./env";

async function start(): Promise<void> {
${connectBlock}  const server = Bun.serve({
    port: apiEnv.PORT,
    fetch: app.fetch,
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(\`[api] Received \${signal}, shutting down...\`);
    server.stop(true);
${closeLine}    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  console.log(\`[api] Hono server listening on http://localhost:\${server.port}\`);
}

void start();
`;
}

export const honoApiModule: ScaffoldModule = {
  id: "api-hono",
  name: "Backend API (Hono + Zod Validator)",
  phase: "api",
  when: (c) => c.api === "hono",
  apply(ctx: ProjectContext): void {
    const hasDb = ctx.config.database !== "none";
    const isMongo = ctx.config.database === "mongodb";

    setupApiPackage(ctx);
    ctx.addDep("apps/api", "hono");
    ctx.addDep("apps/api", "@hono/zod-validator");

    ctx.writeFile("apps/api/src/app.ts", buildHonoAppFile(ctx));
    ctx.writeFile("apps/api/src/index.ts", buildHonoIndexFile(hasDb, isMongo));
  },
};
