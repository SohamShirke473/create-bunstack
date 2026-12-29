import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { scaffoldProject } from "../src/core/runner.ts";
import { getAllModules } from "../src/modules/index.ts";
import {
  type ApiFramework,
  type Database,
  type FrontendBundler,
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

interface FullStackCase {
  label: string;
  projectName: string;
  bundler: FrontendBundler;
  router: Router;
  api: ApiFramework;
  database: Database;
  shadcn: boolean;
}

const MATRIX: FullStackCase[] = [
  {
    label: "vite + tanstack-router + hono + shadcn + postgresql (drizzle)",
    projectName: "fs-vite-tsr-hono-pg",
    bundler: "vite",
    router: "tanstack-router",
    api: "hono",
    database: "postgresql",
    shadcn: true,
  },
  {
    label: "bun + tanstack-router + elysia + shadcn + mongodb (mongoose)",
    projectName: "fs-bun-tsr-elysia-mongo",
    bundler: "bun",
    router: "tanstack-router",
    api: "elysia",
    database: "mongodb",
    shadcn: true,
  },
  {
    label: "vite + react-router + elysia + shadcn + none (DB-less)",
    projectName: "fs-vite-rr-elysia-nodb",
    bundler: "vite",
    router: "react-router",
    api: "elysia",
    database: "none",
    shadcn: true,
  },
  {
    label: "bun + react-router + hono + no-shadcn + none (DB-less)",
    projectName: "fs-bun-rr-hono-nodb",
    bundler: "bun",
    router: "react-router",
    api: "hono",
    database: "none",
    shadcn: false,
  },
];

describe("Part 2 E2E full-stack scaffold, install, typecheck, and build tests", () => {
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
            bundler: item.bundler,
            router: item.router,
            api: item.api,
            database: item.database,
            shadcn: item.shadcn,
            auth: "none",
            install: false,
            git: false,
          });

          await scaffoldProject(config, getAllModules(), {
            skipInstall: true,
            skipGit: true,
          });

          // Base & API layout assertions
          expect(existsSync(path.join(targetDir, "tsconfig.base.json"))).toBe(true);
          expect(existsSync(path.join(targetDir, "packages/shared/package.json"))).toBe(true);
          expect(existsSync(path.join(targetDir, "apps/api/src/app.ts"))).toBe(true);
          expect(existsSync(path.join(targetDir, "apps/web/package.json"))).toBe(true);

          // UI / shadcn assertions
          if (item.shadcn) {
            expect(existsSync(path.join(targetDir, "packages/ui/components.json"))).toBe(true);
            expect(existsSync(path.join(targetDir, "apps/web/components.json"))).toBe(true);
            expect(existsSync(path.join(targetDir, "packages/ui/src/components/button.tsx"))).toBe(
              true,
            );

            const globalsCssPath = path.join(targetDir, "packages/ui/src/styles/globals.css");
            const globalsCss = await Bun.file(globalsCssPath).text();
            const sourceMatches = [...globalsCss.matchAll(/@source\s+"([^"]+)";/g)];
            expect(sourceMatches.length).toBeGreaterThanOrEqual(2);
            for (const match of sourceMatches) {
              const relSource = match[1];
              expect(relSource).toBeDefined();
              if (relSource) {
                const resolvedSource = path.resolve(path.dirname(globalsCssPath), relSource);
                expect(existsSync(resolvedSource)).toBe(true);
              }
            }
          } else {
            expect(existsSync(path.join(targetDir, "packages/ui"))).toBe(false);
          }

          // Bundler assertions
          if (item.bundler === "vite") {
            const viteConfigPath = path.join(targetDir, "apps/web/vite.config.ts");
            expect(existsSync(viteConfigPath)).toBe(true);
            const viteConfig = await Bun.file(viteConfigPath).text();
            expect(viteConfig).toContain('envDir: "../.."');
            expect(viteConfig).toContain("decodeURIComponent");
          } else {
            expect(existsSync(path.join(targetDir, "apps/web/src/server.ts"))).toBe(true);
            expect(existsSync(path.join(targetDir, "apps/web/build.ts"))).toBe(true);
            const bunfigPath = path.join(targetDir, "apps/web/bunfig.toml");
            expect(existsSync(bunfigPath)).toBe(true);
            const bunfig = await Bun.file(bunfigPath).text();
            expect(bunfig).toContain('env = "BUN_PUBLIC_*"');
          }

          // Router assertions
          if (item.router === "tanstack-router") {
            expect(existsSync(path.join(targetDir, "apps/web/tsr.config.json"))).toBe(true);
          } else {
            expect(existsSync(path.join(targetDir, "apps/web/src/router.tsx"))).toBe(true);
          }

          // Install, typecheck, and build
          assertOk("bun install", await exec(["bun", "install"], targetDir));
          assertOk("bun run typecheck", await exec(["bun", "run", "typecheck"], targetDir));
          assertOk("bun run build", await exec(["bun", "run", "build"], targetDir));

          // Build artifact assertions
          expect(existsSync(path.join(targetDir, "apps/api/dist/index.js"))).toBe(true);
          expect(existsSync(path.join(targetDir, "apps/web/dist/index.html"))).toBe(true);

          if (item.shadcn) {
            const cssFiles = await findFilesByExt(path.join(targetDir, "apps/web/dist"), ".css");
            expect(cssFiles.length).toBeGreaterThan(0);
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
