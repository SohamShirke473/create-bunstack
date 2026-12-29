import type { ProjectContext } from "../../core/context.ts";
import type { ScaffoldModule } from "../../core/types.ts";
import { setupApiPackage } from "./common.ts";

function buildElysiaAppFile(ctx: ProjectContext): string {
  const hasDb = ctx.config.database !== "none";
  const dataImport = hasDb
    ? `import { checkDbHealth, createItem, listItems } from "@workspace/db";`
    : `import { checkDbHealth, createItem, listItems } from "./store";`;

  const hooks = ctx.getApiSetupHooks();
  const extraImports = hooks.flatMap((h) => h.imports ?? []);
  const extraMiddleware = hooks.flatMap((h) => h.middleware ?? []);
  const extraRoutes = hooks.flatMap((h) => h.routes ?? []);

  const importsBlock = [
    `import { cors } from "@elysiajs/cors";`,
    dataImport,
    `import { createItemInputSchema, type HealthResponse } from "@workspace/shared";`,
    `import { Elysia } from "elysia";`,
    ...extraImports,
    `import { apiEnv } from "./env";`,
  ].join("\n");

  const middlewareChain = extraMiddleware.map((m) => `\n  ${m}`).join("");
  const routesChain = extraRoutes.map((r) => `\n  ${r}`).join("");

  return `${importsBlock}

export const app = new Elysia()
  .use(
    cors({
      origin: apiEnv.CORS_ORIGIN,
      credentials: true,
    }),
  )${middlewareChain}
  .onError(({ error, set }) => {
    console.error("[api] Unhandled error:", error);
    set.status = 500;
    const message =
      apiEnv.NODE_ENV === "production"
        ? "Internal Server Error"
        : error instanceof Error
          ? error.message
          : "Internal Server Error";
    return { error: message };
  })${routesChain}
  .get("/api/health", async ({ set }) => {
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
    if (database.status === "disconnected") {
      set.status = 503;
    }
    return payload;
  })
  .get("/api/items", async () => {
    const items = await listItems();
    return { items };
  })
  .post(
    "/api/items",
    async ({ body, set }) => {
      const item = await createItem(body);
      set.status = 201;
      return { item };
    },
    {
      body: createItemInputSchema,
    },
  );

export type App = typeof app;
`;
}

function buildElysiaIndexFile(hasDb: boolean, isMongo: boolean): string {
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
${connectBlock}  app.listen(apiEnv.PORT);

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(\`[api] Received \${signal}, shutting down...\`);
    app.stop(true);
${closeLine}    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  console.log(\`[api] Elysia server listening on http://localhost:\${app.server?.port ?? apiEnv.PORT}\`);
}

void start();
`;
}

export const elysiaApiModule: ScaffoldModule = {
  id: "api-elysia",
  name: "Backend API (ElysiaJS + Zod Standard Schema)",
  phase: "api",
  when: (c) => c.api === "elysia",
  apply(ctx: ProjectContext): void {
    const hasDb = ctx.config.database !== "none";
    const isMongo = ctx.config.database === "mongodb";

    setupApiPackage(ctx);
    ctx.addDep("apps/api", "elysia");
    ctx.addDep("apps/api", "@elysiajs/cors");

    ctx.writeFile("apps/api/src/app.ts", buildElysiaAppFile(ctx));
    ctx.writeFile("apps/api/src/index.ts", buildElysiaIndexFile(hasDb, isMongo));
  },
};
