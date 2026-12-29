import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { scaffoldProject } from "../src/core/runner.ts";
import { apiModules } from "../src/modules/api/index.ts";
import { baseModule } from "../src/modules/base/index.ts";
import { dbModules } from "../src/modules/db/index.ts";
import { type ApiFramework, type Database, resolveAndValidateConfig } from "../src/schema.ts";

const part1Modules = [baseModule, ...dbModules, ...apiModules];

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

const tempDirs: string[] = [];

afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

interface MatrixCase {
  label: string;
  projectName: string;
  api: ApiFramework;
  database: Database;
  liveSmokeTest: boolean;
}

const MATRIX: MatrixCase[] = [
  {
    label: "hono + postgresql (drizzle) + auth: none",
    projectName: "test-hono-pg",
    api: "hono",
    database: "postgresql",
    liveSmokeTest: false,
  },
  {
    label: "elysia + mongodb (mongoose) + auth: none",
    projectName: "test-elysia-mongo",
    api: "elysia",
    database: "mongodb",
    liveSmokeTest: false,
  },
  {
    label: "hono + none (DB-less) + auth: none",
    projectName: "test-hono-nodb",
    api: "hono",
    database: "none",
    liveSmokeTest: true,
  },
  {
    label: "elysia + none (DB-less) + auth: none",
    projectName: "test-elysia-nodb",
    api: "elysia",
    database: "none",
    liveSmokeTest: true,
  },
];

describe("Part 1 E2E scaffold, install, typecheck, build, and smoke tests", () => {
  for (const item of MATRIX) {
    test(
      item.label,
      async () => {
        const rootTmp = await mkdtemp(path.join(os.tmpdir(), `bunstack-${item.projectName}-`));
        tempDirs.push(rootTmp);
        const targetDir = path.join(rootTmp, item.projectName);

        const config = resolveAndValidateConfig({
          projectName: item.projectName,
          targetDir,
          api: item.api,
          database: item.database,
          auth: "none",
          install: false,
          git: false,
        });

        await scaffoldProject(config, part1Modules, {
          skipInstall: true,
          skipGit: true,
        });

        // Expected workspace layout assertions
        expect(existsSync(path.join(targetDir, "tsconfig.base.json"))).toBe(true);
        expect(existsSync(path.join(targetDir, "packages/typescript-config"))).toBe(false);
        expect(existsSync(path.join(targetDir, "packages/shared/package.json"))).toBe(true);
        expect(existsSync(path.join(targetDir, "apps/api/src/app.ts"))).toBe(true);
        expect(existsSync(path.join(targetDir, ".env.example"))).toBe(true);

        const hasDb = item.database !== "none";
        expect(existsSync(path.join(targetDir, "packages/db/package.json"))).toBe(hasDb);
        expect(existsSync(path.join(targetDir, "apps/api/src/store.ts"))).toBe(!hasDb);

        // Install, typecheck, and build
        assertOk("bun install", await exec(["bun", "install"], targetDir));
        assertOk("bun run typecheck", await exec(["bun", "run", "typecheck"], targetDir));
        assertOk("bun run build", await exec(["bun", "run", "build"], targetDir));

        // Live HTTP smoke tests for DB-less stacks
        if (item.liveSmokeTest) {
          const smokeScript = `
import { app } from "./apps/api/src/app.ts";

const handleRequest = (req: Request): Promise<Response> =>
  typeof app.handle === "function" ? app.handle(req) : Promise.resolve(app.fetch(req));

const healthRes = await handleRequest(new Request("http://localhost/api/health"));
if (healthRes.status !== 200) throw new Error("GET /api/health status " + healthRes.status);
const health = await healthRes.json();
if (health.status !== "ok" || health.database?.status !== "disabled") {
  throw new Error("Unexpected health payload: " + JSON.stringify(health));
}

const postReq = new Request("http://localhost/api/items", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ title: "Smoke test item" }),
});
const postRes = await handleRequest(postReq);
if (postRes.status !== 201) throw new Error("POST /api/items status " + postRes.status);
const created = await postRes.json();
if (created.item?.title !== "Smoke test item" || created.item?.completed !== false) {
  throw new Error("Unexpected created payload: " + JSON.stringify(created));
}

const getReq = new Request("http://localhost/api/items");
const getRes = await handleRequest(getReq);
if (getRes.status !== 200) throw new Error("GET /api/items status " + getRes.status);
const list = await getRes.json();
if (!Array.isArray(list.items) || list.items.length !== 1 || list.items[0].id !== created.item.id) {
  throw new Error("Unexpected list payload: " + JSON.stringify(list));
}

console.log(JSON.stringify({ ok: true, health, created, list }));
`;
          const smokeRes = await exec(["bun", "-e", smokeScript], targetDir);
          assertOk("live smoke test", smokeRes);
        }
      },
      { timeout: 120_000 },
    );
  }
});
