import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { copyFile, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { scaffoldProject } from "../src/core/runner.ts";
import { getAllModules } from "../src/modules/index.ts";
import {
  type ApiFramework,
  type AuthProvider,
  type Database,
  type DeployTarget,
  type FrontendBundler,
  type Linter,
  type Router,
  resolveAndValidateConfig,
} from "../src/schema.ts";

interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

async function exec(cmd: string[], cwd: string): Promise<RunResult> {
  const proc = Bun.spawn(cmd, {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { exitCode, stdout, stderr };
}

function assertOk(label: string, result: RunResult): void {
  if (result.exitCode !== 0) {
    throw new Error(
      `${label} failed with exit code ${result.exitCode}\n--- STDOUT ---\n${result.stdout}\n--- STDERR ---\n${result.stderr}`,
    );
  }
}

async function findFilesByExt(dir: string, ext: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await findFilesByExt(fullPath, ext)));
    } else if (entry.name.endsWith(ext)) {
      results.push(fullPath);
    }
  }
  return results;
}

const tempDirs = new Set<string>();

afterAll(async () => {
  await Promise.all([...tempDirs].map((dir) => rm(dir, { recursive: true, force: true })));
  tempDirs.clear();
});

interface MatrixCase {
  label: string;
  projectName: string;
  auth: AuthProvider;
  database: Database;
  api: ApiFramework;
  bundler: FrontendBundler;
  router: Router;
  shadcn: boolean;
  linter: Linter;
  deploy: DeployTarget[];
}

const MATRIX: MatrixCase[] = [
  {
    label:
      "better-auth + postgresql (drizzle) + hono + vite + tanstack-router + shadcn + biome + docker",
    projectName: "mx-ba-pg-hono-vite-tsr-biome",
    auth: "better-auth",
    database: "postgresql",
    api: "hono",
    bundler: "vite",
    router: "tanstack-router",
    shadcn: true,
    linter: "biome",
    deploy: ["docker"],
  },
  {
    label:
      "better-auth + mongodb (mongoose) + elysia + bun + react-router + shadcn + oxlint + docker",
    projectName: "mx-ba-mongo-elysia-bun-rr-oxlint",
    auth: "better-auth",
    database: "mongodb",
    api: "elysia",
    bundler: "bun",
    router: "react-router",
    shadcn: true,
    linter: "oxlint",
    deploy: ["docker"],
  },
  {
    label: "clerk + none + hono + bun + tanstack-router + shadcn + eslint + docker",
    projectName: "mx-clerk-nodb-hono-bun-tsr-eslint",
    auth: "clerk",
    database: "none",
    api: "hono",
    bundler: "bun",
    router: "tanstack-router",
    shadcn: true,
    linter: "eslint",
    deploy: ["docker"],
  },
  {
    label:
      "clerk + postgresql (drizzle) + elysia + vite + react-router + no-shadcn + biome + no-deploy",
    projectName: "mx-clerk-pg-elysia-vite-rr-noshadcn",
    auth: "clerk",
    database: "postgresql",
    api: "elysia",
    bundler: "vite",
    router: "react-router",
    shadcn: false,
    linter: "biome",
    deploy: [],
  },
  {
    label:
      "better-auth + sqlite (drizzle) + hono + vite + tanstack-router + shadcn + biome + docker",
    projectName: "mx-ba-sqlite-hono-vite-tsr-biome",
    auth: "better-auth",
    database: "sqlite",
    api: "hono",
    bundler: "vite",
    router: "tanstack-router",
    shadcn: true,
    linter: "biome",
    deploy: ["docker"],
  },
];

describe("Full pairwise E2E verification matrix (install, typecheck, lint, build)", () => {
  for (const item of MATRIX) {
    test(
      item.label,
      async () => {
        const rootTmp = await mkdtemp(path.join(os.tmpdir(), `bunstack-${item.projectName}-`));
        tempDirs.add(rootTmp);
        const targetDir = path.join(rootTmp, item.projectName);

        try {
          const config = resolveAndValidateConfig({
            projectName: item.projectName,
            targetDir,
            auth: item.auth,
            database: item.database,
            api: item.api,
            bundler: item.bundler,
            router: item.router,
            shadcn: item.shadcn,
            linter: item.linter,
            deploy: item.deploy,
            install: false,
            git: false,
          });

          await scaffoldProject(config, getAllModules(), {
            skipInstall: true,
            skipGit: true,
          });

          // Base & no config packages assertions
          expect(existsSync(path.join(targetDir, "tsconfig.base.json"))).toBe(true);
          expect(existsSync(path.join(targetDir, "packages/shared/package.json"))).toBe(true);
          expect(existsSync(path.join(targetDir, "packages/eslint-config"))).toBe(false);
          expect(existsSync(path.join(targetDir, "packages/typescript-config"))).toBe(false);
          expect(existsSync(path.join(targetDir, "packages/biome-config"))).toBe(false);

          // Auth assertions
          expect(existsSync(path.join(targetDir, "packages/auth/package.json"))).toBe(true);
          if (
            item.auth === "better-auth" &&
            (item.database === "postgresql" || item.database === "sqlite")
          ) {
            expect(existsSync(path.join(targetDir, "packages/db/src/schema/auth.ts"))).toBe(true);
          }

          // SQLite-specific generated file assertions
          if (item.database === "sqlite") {
            const itemsSchema = await readFile(
              path.join(targetDir, "packages/db/src/schema/items.ts"),
              "utf8",
            );
            expect(itemsSchema).toContain("sqliteTable");

            const authSchema = await readFile(
              path.join(targetDir, "packages/db/src/schema/auth.ts"),
              "utf8",
            );
            expect(authSchema).toContain("sqliteTable");

            const drizzleConfig = await readFile(
              path.join(targetDir, "packages/db/drizzle.config.ts"),
              "utf8",
            );
            expect(drizzleConfig).toContain('dialect: "sqlite"');

            const authIndex = await readFile(
              path.join(targetDir, "packages/auth/src/index.ts"),
              "utf8",
            );
            expect(authIndex).toContain('provider: "sqlite"');

            const dockerCompose = await readFile(
              path.join(targetDir, "docker-compose.yml"),
              "utf8",
            );
            expect(dockerCompose).toContain("sqlite_data:/app/data");
            expect(dockerCompose).not.toMatch(/^\s{2}db:/m);

            const apiDockerfile = await readFile(
              path.join(targetDir, "apps/api/Dockerfile"),
              "utf8",
            );
            expect(apiDockerfile).toContain("/app/data");

            const gitignore = await readFile(path.join(targetDir, ".gitignore"), "utf8");
            expect(gitignore).toContain("data/*.db");
          }

          // Linter assertions
          if (item.linter === "biome") {
            expect(existsSync(path.join(targetDir, "biome.json"))).toBe(true);
            expect(existsSync(path.join(targetDir, ".oxlintrc.json"))).toBe(false);
            expect(existsSync(path.join(targetDir, "eslint.config.js"))).toBe(false);
          } else if (item.linter === "oxlint") {
            expect(existsSync(path.join(targetDir, ".oxlintrc.json"))).toBe(true);
            expect(existsSync(path.join(targetDir, ".oxfmtrc.json"))).toBe(true);
            expect(existsSync(path.join(targetDir, "biome.json"))).toBe(false);
            expect(existsSync(path.join(targetDir, "eslint.config.js"))).toBe(false);
          } else if (item.linter === "eslint") {
            expect(existsSync(path.join(targetDir, "eslint.config.js"))).toBe(true);
            expect(existsSync(path.join(targetDir, ".prettierrc"))).toBe(true);
            expect(existsSync(path.join(targetDir, "biome.json"))).toBe(false);
            expect(existsSync(path.join(targetDir, ".oxlintrc.json"))).toBe(false);
          }

          // Docker deploy assertions
          const hasDocker = item.deploy.includes("docker");
          expect(existsSync(path.join(targetDir, "docker-compose.yml"))).toBe(hasDocker);
          expect(existsSync(path.join(targetDir, "apps/api/Dockerfile"))).toBe(hasDocker);
          expect(existsSync(path.join(targetDir, "apps/web/Dockerfile"))).toBe(hasDocker);
          expect(existsSync(path.join(targetDir, "apps/web/nginx.conf"))).toBe(hasDocker);
          expect(existsSync(path.join(targetDir, ".dockerignore"))).toBe(hasDocker);

          // Install, typecheck, lint, build
          assertOk("bun install", await exec(["bun", "install"], targetDir));

          if (item.database === "sqlite") {
            await copyFile(path.join(targetDir, ".env.example"), path.join(targetDir, ".env"));
            assertOk("bun run db:push", await exec(["bun", "run", "db:push"], targetDir));
            expect(existsSync(path.join(targetDir, "data/local.db"))).toBe(true);
          }

          assertOk("bun run typecheck", await exec(["bun", "run", "typecheck"], targetDir));
          assertOk("bun run lint", await exec(["bun", "run", "lint"], targetDir));
          assertOk("bun run build", await exec(["bun", "run", "build"], targetDir));

          // Format check for biome and oxlint
          if (item.linter === "biome" || item.linter === "oxlint") {
            assertOk("bun run format", await exec(["bun", "run", "format"], targetDir));
          }

          // Build artifact assertions
          expect(existsSync(path.join(targetDir, "apps/api/dist/index.js"))).toBe(true);
          expect(existsSync(path.join(targetDir, "apps/web/dist/index.html"))).toBe(true);

          if (item.shadcn) {
            const cssFiles = await findFilesByExt(path.join(targetDir, "apps/web/dist"), ".css");
            expect(cssFiles.length).toBeGreaterThan(0);
          }

          // Live SQLite HTTP smoke test
          if (item.database === "sqlite") {
            const smokeScript = `
              import { app } from "./apps/api/src/app.ts";

              const healthRes = await app.request("/api/health");
              if (healthRes.status !== 200) {
                throw new Error("Expected /api/health 200, got " + healthRes.status + ": " + (await healthRes.text()));
              }
              const healthBody = await healthRes.json();
              if (healthBody?.database?.status !== "connected") {
                throw new Error("Expected database.status === connected, got " + JSON.stringify(healthBody));
              }

              const createRes = await app.request("/api/items", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ title: "SQLite works" }),
              });
              if (createRes.status !== 201) {
                throw new Error("Expected POST /api/items 201, got " + createRes.status + ": " + (await createRes.text()));
              }

              const listRes = await app.request("/api/items");
              if (listRes.status !== 200) {
                throw new Error("Expected GET /api/items 200, got " + listRes.status + ": " + (await listRes.text()));
              }
              const listBody = await listRes.json();
              const items = Array.isArray(listBody) ? listBody : listBody?.items;
              if (!Array.isArray(items) || !items.some((i) => i.title === "SQLite works")) {
                throw new Error("Expected persisted item 'SQLite works', got " + JSON.stringify(listBody));
              }
              console.log("SQLite HTTP smoke test passed:", JSON.stringify({ health: healthBody.database, count: items.length }));
            `;
            assertOk(
              "SQLite live HTTP smoke test",
              await exec(["bun", "--env-file=.env", "-e", smokeScript], targetDir),
            );
          }
        } finally {
          await rm(rootTmp, { recursive: true, force: true });
          tempDirs.delete(rootTmp);
        }
      },
      { timeout: 180_000 },
    );
  }
});
