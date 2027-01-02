import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ProjectContext } from "../src/core/context.ts";
import { scaffoldProject } from "../src/core/runner.ts";
import { writeVirtualFs } from "../src/core/writer.ts";
import { baseModule } from "../src/modules/base/index.ts";
import { formatReproducibleCommand, resolveAndValidateConfig } from "../src/schema.ts";

describe("resolveAndValidateConfig", () => {
  test("applies defaults and derives drizzle for postgresql", () => {
    const config = resolveAndValidateConfig({
      projectName: "my-app",
      targetDir: "/tmp/my-app",
    });

    expect(config.bundler).toBe("vite");
    expect(config.router).toBe("tanstack-router");
    expect(config.api).toBe("hono");
    expect(config.database).toBe("postgresql");
    expect(config.orm).toBe("drizzle");
    expect(config.auth).toBe("better-auth");
    expect(config.linter).toBe("biome");
    expect(config.deploy).toEqual(["docker"]);
    expect(config.shadcn).toBe(true);
    expect(config.install).toBe(true);
    expect(config.git).toBe(true);
  });

  test("derives drizzle for sqlite and allows better-auth", () => {
    const config = resolveAndValidateConfig({
      projectName: "sqlite-app",
      targetDir: "/tmp/sqlite-app",
      database: "sqlite",
      auth: "better-auth",
    });

    expect(config.database).toBe("sqlite");
    expect(config.orm).toBe("drizzle");
    expect(config.auth).toBe("better-auth");
  });

  test("derives mongoose for mongodb", () => {
    const config = resolveAndValidateConfig({
      projectName: "mongo-app",
      targetDir: "/tmp/mongo-app",
      database: "mongodb",
    });

    expect(config.database).toBe("mongodb");
    expect(config.orm).toBe("mongoose");
  });

  test("derives none ORM and none auth for database none", () => {
    const config = resolveAndValidateConfig({
      projectName: "dbless-app",
      targetDir: "/tmp/dbless-app",
      database: "none",
    });

    expect(config.database).toBe("none");
    expect(config.orm).toBe("none");
    expect(config.auth).toBe("none");
  });

  test("rejects mismatched database and ORM combinations", () => {
    expect(() =>
      resolveAndValidateConfig({
        projectName: "bad-orm",
        targetDir: "/tmp/bad-orm",
        database: "postgresql",
        orm: "mongoose",
      }),
    ).toThrow(/Incompatible database\/ORM combination/);

    expect(() =>
      resolveAndValidateConfig({
        projectName: "bad-orm-2",
        targetDir: "/tmp/bad-orm-2",
        database: "mongodb",
        orm: "drizzle",
      }),
    ).toThrow(/Incompatible database\/ORM combination/);

    expect(() =>
      resolveAndValidateConfig({
        projectName: "bad-orm-3",
        targetDir: "/tmp/bad-orm-3",
        database: "none",
        orm: "drizzle",
      }),
    ).toThrow(/Incompatible database\/ORM combination/);

    expect(() =>
      resolveAndValidateConfig({
        projectName: "bad-orm-4",
        targetDir: "/tmp/bad-orm-4",
        database: "sqlite",
        orm: "mongoose",
      }),
    ).toThrow(/Incompatible database\/ORM combination/);
  });

  test("rejects better-auth when database is none", () => {
    expect(() =>
      resolveAndValidateConfig({
        projectName: "bad-auth",
        targetDir: "/tmp/bad-auth",
        database: "none",
        auth: "better-auth",
      }),
    ).toThrow(/better-auth.*requires a database/);
  });

  test("allows clerk when database is none", () => {
    const config = resolveAndValidateConfig({
      projectName: "clerk-dbless",
      targetDir: "/tmp/clerk-dbless",
      database: "none",
      auth: "clerk",
    });

    expect(config.database).toBe("none");
    expect(config.orm).toBe("none");
    expect(config.auth).toBe("clerk");
  });

  test("allows none auth when database is none", () => {
    const config = resolveAndValidateConfig({
      projectName: "no-auth-no-db",
      targetDir: "/tmp/no-auth-no-db",
      database: "none",
      auth: "none",
    });

    expect(config.database).toBe("none");
    expect(config.orm).toBe("none");
    expect(config.auth).toBe("none");
  });

  test("rejects invalid projectName values", () => {
    for (const invalidName of ["", "MyApp", "-leading-dash", "has space", "bad/name", "bad.name"]) {
      expect(() =>
        resolveAndValidateConfig({
          projectName: invalidName,
          targetDir: "/tmp/invalid",
        }),
      ).toThrow(/Invalid project configuration/);
    }
  });
});

describe("formatReproducibleCommand", () => {
  test("formats all flags including deploy and booleans", () => {
    const config = resolveAndValidateConfig({
      projectName: "demo-stack",
      targetDir: "/tmp/demo-stack",
      bundler: "bun",
      router: "react-router",
      api: "elysia",
      database: "mongodb",
      auth: "none",
      linter: "oxlint",
      deploy: ["docker"],
      shadcn: false,
      install: true,
      git: false,
    });

    expect(formatReproducibleCommand(config)).toBe(
      "bunx create-bunstack demo-stack --bundler bun --router react-router --api elysia --database mongodb --orm mongoose --auth none --linter oxlint --deploy docker --no-shadcn --install --no-git",
    );
  });

  test("formats --no-deploy when deploy array is empty", () => {
    const config = resolveAndValidateConfig({
      projectName: "nodeploy-app",
      targetDir: "/tmp/nodeploy-app",
      deploy: [],
    });

    expect(formatReproducibleCommand(config)).toContain("--no-deploy");
  });
});

describe("ProjectContext", () => {
  test("sorts dependencies deterministically, merges turbo.json, and groups .env.example", () => {
    const config = resolveAndValidateConfig({
      projectName: "ctx-test",
      targetDir: "/tmp/ctx-test",
      database: "none",
      auth: "none",
    });
    const ctx = new ProjectContext(config);

    ctx.ensurePackage("apps/api", { name: "@workspace/api", private: true });
    ctx.addDep("apps/api", "zod");
    ctx.addDep("apps/api", "hono");
    ctx.addDep("apps/api", "@hono/zod-validator");
    ctx.addDevDep("apps/api", "typescript");
    ctx.addDevDep("apps/api", "@types/bun");

    ctx.addTurboTask("build", { dependsOn: ["^build"] });
    ctx.addTurboTask("build", { outputs: ["dist/**"] });
    ctx.addTurboTask("typecheck", { dependsOn: ["^typecheck"] });
    ctx.addTurboGlobalEnv("Z_VAR");
    ctx.addTurboGlobalEnv("A_VAR");
    ctx.addTurboGlobalEnv("Z_VAR");

    ctx.addEnvVar({
      key: "PORT",
      defaultValue: "3001",
      scope: "api",
      comment: "API server port",
    });
    ctx.addEnvVar({
      key: "DATABASE_URL",
      defaultValue: "postgres://localhost:5432/app",
      scope: "api",
      required: true,
    });
    ctx.addEnvVar({
      key: "VITE_API_URL",
      defaultValue: "http://localhost:3001",
      scope: "web",
    });
    ctx.addEnvVar({
      key: "NODE_ENV",
      defaultValue: "development",
      scope: "root",
    });

    const files = ctx.finalize();

    const pkgJson = JSON.parse(files.get("apps/api/package.json") ?? "{}") as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(Object.keys(pkgJson.dependencies)).toEqual(["@hono/zod-validator", "hono", "zod"]);
    expect(Object.keys(pkgJson.devDependencies)).toEqual(["@types/bun", "typescript"]);

    const turboJson = JSON.parse(files.get("turbo.json") ?? "{}") as {
      $schema: string;
      globalEnv: string[];
      tasks: Record<string, { dependsOn?: string[]; outputs?: string[] }>;
    };
    expect(turboJson.$schema).toBe("https://turbo.build/schema.json");
    expect(turboJson.globalEnv).toEqual(["A_VAR", "Z_VAR"]);
    expect(turboJson.tasks.build).toEqual({ dependsOn: ["^build"], outputs: ["dist/**"] });
    expect(turboJson.tasks.typecheck).toEqual({ dependsOn: ["^typecheck"] });

    const envExample = files.get(".env.example") ?? "";
    expect(envExample).toBe(
      [
        "# Root",
        "NODE_ENV=development",
        "",
        "# API (apps/api)",
        "# required",
        "DATABASE_URL=postgres://localhost:5432/app",
        "# API server port",
        "PORT=3001",
        "",
        "# Web (apps/web)",
        "VITE_API_URL=http://localhost:3001",
        "",
      ].join("\n"),
    );
  });

  test("merges and deduplicates turbo task arrays, supports peerDeps, appendFile, and hooks", () => {
    const config = resolveAndValidateConfig({
      projectName: "ctx-ext-test",
      targetDir: "/tmp/ctx-ext-test",
      database: "none",
      auth: "none",
    });
    const ctx = new ProjectContext(config);

    ctx.ensurePackage("packages/ui", { name: "@workspace/ui", private: true });
    ctx.addPeerDep("packages/ui", "react", "^19.0.0");
    ctx.addPeerDep("packages/ui", "react-dom", "^19.0.0");
    expect(ctx.listPackages()).toEqual(["packages/ui"]);

    ctx.addTurboTask("build", {
      dependsOn: ["^build", "codegen"],
      inputs: ["src/**"],
      outputs: ["dist/**"],
      env: ["NODE_ENV"],
    });
    ctx.addTurboTask("build", {
      dependsOn: ["^build", "lint"],
      inputs: ["src/**", "package.json"],
      outputs: ["dist/**", ".next/**"],
      env: ["NODE_ENV", "API_URL"],
      cache: true,
    });

    ctx.addEnvVar({
      key: "DATABASE_URL",
      defaultValue: "postgres://localhost/a",
      scope: "root",
      comment: "DB url",
      required: true,
    });
    ctx.addEnvVar({
      key: "DATABASE_URL",
      defaultValue: "postgres://localhost/b",
      scope: "api",
      comment: "DB connection string",
      required: true,
    });
    expect(ctx.getEnvVars()).toHaveLength(1);
    expect(ctx.getEnvVars()[0]?.scope).toBe("api");

    ctx.writeFile("packages/db/src/schema/index.ts", 'export * from "./items";\n');
    ctx.appendFile("packages/db/src/schema/index.ts", 'export * from "./auth";\n');
    expect(ctx.readFile("packages/db/src/schema/index.ts")).toBe(
      'export * from "./items";\nexport * from "./auth";\n',
    );

    ctx.addApiEnvField("BETTER_AUTH_SECRET", "z.string().min(32)");
    expect(ctx.getApiEnvFields()).toEqual([
      { key: "BETTER_AUTH_SECRET", zodExpr: "z.string().min(32)" },
    ]);

    ctx.addApiSetupHook({
      imports: ['import { auth } from "@workspace/auth";'],
      routes: ['.all("/api/auth/*", (c) => auth.handler(c.req.raw))'],
    });
    expect(ctx.getApiSetupHooks()).toEqual([
      {
        imports: ['import { auth } from "@workspace/auth";'],
        routes: ['.all("/api/auth/*", (c) => auth.handler(c.req.raw))'],
      },
    ]);

    ctx.addWebEnvField({
      name: "clerkPublishableKey",
      envSuffix: "CLERK_PUBLISHABLE_KEY",
      zodExpr: "z.string().min(1)",
    });
    expect(ctx.getWebEnvFields()).toEqual([
      {
        name: "clerkPublishableKey",
        envSuffix: "CLERK_PUBLISHABLE_KEY",
        zodExpr: "z.string().min(1)",
      },
    ]);

    ctx.addWebRoute({
      path: "/settings",
      fileBasename: "settings",
      importPath: "../components/settings-view",
      componentName: "SettingsView",
      navLabel: "Settings",
    });
    expect(ctx.getWebRoutes()).toEqual([
      {
        path: "/settings",
        fileBasename: "settings",
        importPath: "../components/settings-view",
        componentName: "SettingsView",
        navLabel: "Settings",
      },
    ]);

    ctx.addWebProvider({
      importLine: 'import { AuthProvider } from "./auth-provider";',
      wrapperOpen: "<AuthProvider>",
      wrapperClose: "</AuthProvider>",
      insideRouter: true,
    });
    expect(ctx.getWebProviders()).toEqual([
      {
        importLine: 'import { AuthProvider } from "./auth-provider";',
        wrapperOpen: "<AuthProvider>",
        wrapperClose: "</AuthProvider>",
        insideRouter: true,
      },
    ]);

    const files = ctx.finalize();
    const uiPkg = JSON.parse(files.get("packages/ui/package.json") ?? "{}") as {
      peerDependencies: Record<string, string>;
    };
    expect(uiPkg.peerDependencies).toEqual({
      react: "^19.0.0",
      "react-dom": "^19.0.0",
    });

    const turboJson = JSON.parse(files.get("turbo.json") ?? "{}") as {
      tasks: Record<
        string,
        {
          dependsOn?: string[];
          inputs?: string[];
          outputs?: string[];
          env?: string[];
          cache?: boolean;
        }
      >;
    };
    expect(turboJson.tasks.build).toEqual({
      dependsOn: ["^build", "codegen", "lint"],
      inputs: ["src/**", "package.json"],
      outputs: ["dist/**", ".next/**"],
      env: ["NODE_ENV", "API_URL"],
      cache: true,
    });

    const envExample = files.get(".env.example") ?? "";
    expect(envExample).toBe(
      [
        "# API (apps/api)",
        "# DB connection string (required)",
        "DATABASE_URL=postgres://localhost/b",
        "",
      ].join("\n"),
    );
  });
});

describe("writeVirtualFs", () => {
  const tempDirs: string[] = [];

  afterAll(async () => {
    await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  test("rejects non-empty target directory unless overwrite is true", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "bunstack-writer-"));
    tempDirs.push(dir);
    await Bun.write(path.join(dir, "existing.txt"), "hello");

    const files = new Map<string, string>([["a.txt", "world"]]);
    await expect(writeVirtualFs(dir, files)).rejects.toThrow(/is not empty/);

    const written = await writeVirtualFs(dir, files, { overwrite: true });
    expect(written).toEqual(["a.txt"]);
    expect(await Bun.file(path.join(dir, "a.txt")).text()).toBe("world");
  });

  test("rejects path traversal outside target directory", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "bunstack-traversal-"));
    tempDirs.push(dir);

    const files = new Map<string, string>([["../escape.txt", "nope"]]);
    await expect(writeVirtualFs(dir, files, { overwrite: true })).rejects.toThrow(
      /outside target directory/,
    );
  });

  test("creates an initial git commit when git is enabled", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "bunstack-git-commit-"));
    tempDirs.push(dir);

    const config = resolveAndValidateConfig({
      projectName: "git-test-app",
      targetDir: dir,
      database: "none",
      auth: "none",
      git: true,
      install: false,
    });

    await scaffoldProject(config, [baseModule], { overwrite: true, skipInstall: true });

    const logProc = Bun.spawn(["git", "log", "-1", "--pretty=%s"], {
      cwd: dir,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(await logProc.exited).toBe(0);
    const subject = (await new Response(logProc.stdout).text()).trim();
    expect(subject).toBe("chore: initial commit");

    const statusProc = Bun.spawn(["git", "status", "--porcelain"], {
      cwd: dir,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(await statusProc.exited).toBe(0);
    expect((await new Response(statusProc.stdout).text()).trim()).toBe("");
  });
});
