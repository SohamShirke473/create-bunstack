#!/usr/bin/env bun
import { resolve } from "node:path";
import { log, outro, spinner } from "@clack/prompts";
import { Command } from "commander";
import pc from "picocolors";
import { type CliPromptInput, runInteractivePrompts } from "./cli/prompts.ts";
import { scaffoldProject } from "./core/runner.ts";
import { getAllModules } from "./modules/index.ts";
import {
  type ApiFramework,
  ApiFrameworkSchema,
  type AuthProvider,
  AuthProviderSchema,
  type Database,
  DatabaseSchema,
  type DeployTarget,
  DeployTargetSchema,
  type FrontendBundler,
  FrontendBundlerSchema,
  type Linter,
  LinterSchema,
  type Orm,
  OrmSchema,
  type Router,
  RouterSchema,
  resolveAndValidateConfig,
} from "./schema.ts";

interface RawCliOptions {
  bundler?: string;
  router?: string;
  api?: string;
  database?: string;
  orm?: string;
  auth?: string;
  linter?: string;
  deploy?: string | boolean;
  shadcn?: boolean;
  install?: boolean;
  git?: boolean;
  yes?: boolean;
  overwrite?: boolean;
}

function parseEnum<T extends string>(
  raw: string | undefined,
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
  flagName: string,
  allowed: readonly string[],
): T | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      `Invalid value "${raw}" for ${flagName}. Expected one of: ${allowed.join(", ")}.`,
    );
  }
  return result.data;
}

function parseDeploy(raw: string | boolean | undefined): DeployTarget[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === false) {
    return [];
  }
  if (raw === true) {
    return ["docker"];
  }
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (parts.length === 0) {
    return [];
  }
  const targets: DeployTarget[] = [];
  for (const part of parts) {
    const parsed = DeployTargetSchema.safeParse(part);
    if (!parsed.success) {
      throw new Error(
        `Invalid deploy target "${part}". Expected one of: ${DeployTargetSchema.options.join(", ")}.`,
      );
    }
    targets.push(parsed.data);
  }
  return [...new Set(targets)];
}

export async function runCli(argv: string[] = process.argv): Promise<void> {
  const program = new Command();

  program
    .name("create-bunstack")
    .description("Scaffold a production-ready Bun fullstack monorepo")
    .version("0.1.0")
    .argument("[project-name]", "Name of the project directory to create")
    .option("--bundler <bundler>", "Frontend bundler (vite | bun)")
    .option("--router <router>", "Frontend router (tanstack-router | react-router)")
    .option("--api <framework>", "API framework (hono | elysia)")
    .option("--database <db>", "Database (postgresql | sqlite | mongodb | none)")
    .option("--orm <orm>", "ORM (drizzle | mongoose | none)")
    .option("--auth <provider>", "Auth provider (better-auth | clerk | none)")
    .option("--linter <linter>", "Linter & formatter (biome | oxlint | eslint)")
    .option("--deploy <targets>", "Comma-separated deployment targets (docker)")
    .option("--no-deploy", "Skip deployment configuration")
    .option("--shadcn", "Include shadcn/ui setup")
    .option("--no-shadcn", "Skip shadcn/ui setup")
    .option("--install", "Run bun install after scaffolding")
    .option("--no-install", "Skip bun install")
    .option("--git", "Initialize git repository")
    .option("--no-git", "Skip git initialization")
    .option("-y, --yes", "Accept defaults and skip interactive prompts")
    .option("--overwrite", "Overwrite non-empty target directory")
    .parse(argv);

  const opts = program.opts<RawCliOptions>();
  const projectNameArg = program.args[0];

  const bundler = parseEnum<FrontendBundler>(
    opts.bundler,
    FrontendBundlerSchema,
    "--bundler",
    FrontendBundlerSchema.options,
  );
  const router = parseEnum<Router>(opts.router, RouterSchema, "--router", RouterSchema.options);
  const api = parseEnum<ApiFramework>(
    opts.api,
    ApiFrameworkSchema,
    "--api",
    ApiFrameworkSchema.options,
  );
  const database = parseEnum<Database>(
    opts.database,
    DatabaseSchema,
    "--database",
    DatabaseSchema.options,
  );
  const orm = parseEnum<Orm>(opts.orm, OrmSchema, "--orm", OrmSchema.options);
  const auth = parseEnum<AuthProvider>(
    opts.auth,
    AuthProviderSchema,
    "--auth",
    AuthProviderSchema.options,
  );
  const linter = parseEnum<Linter>(opts.linter, LinterSchema, "--linter", LinterSchema.options);
  const deploy = parseDeploy(opts.deploy);

  const resolveTargetDir = (name: string) => resolve(process.cwd(), name);

  let configInput: Parameters<typeof resolveAndValidateConfig>[0];

  if (opts.yes) {
    const projectName = projectNameArg ?? "my-bunstack-app";
    configInput = {
      projectName,
      targetDir: resolveTargetDir(projectName),
      bundler,
      router,
      api,
      database,
      orm,
      auth,
      linter,
      deploy,
      shadcn: opts.shadcn,
      install: opts.install,
      git: opts.git,
    };
  } else {
    const partial: CliPromptInput = {
      projectName: projectNameArg,
      bundler,
      router,
      api,
      database,
      auth,
      linter,
      deploy,
      shadcn: opts.shadcn,
      install: opts.install,
      git: opts.git,
    };
    const prompted = await runInteractivePrompts(partial, resolveTargetDir);
    configInput = {
      ...prompted,
      orm: orm ?? prompted.orm,
    };
  }

  const config = resolveAndValidateConfig(configInput);

  const spin = spinner();
  let spinnerActive = true;
  spin.start(`Scaffolding ${pc.cyan(config.projectName)}...`);
  let result: Awaited<ReturnType<typeof scaffoldProject>>;
  try {
    result = await scaffoldProject(config, getAllModules(), {
      overwrite: opts.overwrite,
      onFilesWritten: (filesWritten) => {
        if (spinnerActive) {
          spin.stop(`Scaffolded ${pc.green(String(filesWritten.length))} files.`);
          spinnerActive = false;
        }
      },
      onStep: (label) => {
        log.step(label);
      },
    });
    if (spinnerActive) {
      spin.stop(`Scaffolded ${pc.green(String(result.filesWritten.length))} files.`);
      spinnerActive = false;
    }
  } catch (err) {
    if (spinnerActive) {
      spin.stop(pc.red("Scaffolding failed."));
      spinnerActive = false;
    }
    throw err;
  }

  log.info(`Reproducible command:\n  ${pc.cyan(result.command)}`);

  const cdStep = `cd ${config.projectName}`;
  const filteredSteps = result.nextSteps.filter((s) => s !== cdStep && s !== "bun run dev");
  const steps = [cdStep, ...new Set(filteredSteps), "bun run dev"];
  log.message(`Next steps:\n${steps.map((s) => `  ${pc.dim("→")} ${s}`).join("\n")}`);

  outro(pc.green("Done!"));
}

if (import.meta.main) {
  runCli().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(pc.red(`\nError: ${message}\n`));
    process.exit(1);
  });
}
