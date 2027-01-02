import { cancel, confirm, intro, isCancel, multiselect, select, text } from "@clack/prompts";
import pc from "picocolors";
import {
  type ApiFramework,
  type AuthProvider,
  type Database,
  DEFAULT_CONFIG,
  type DeployTarget,
  deriveOrm,
  type FrontendBundler,
  type Linter,
  PROJECT_NAME_REGEX,
  type ProjectConfig,
  type Router,
} from "../schema.ts";

export interface CliPromptInput {
  projectName?: string;
  bundler?: FrontendBundler;
  router?: Router;
  api?: ApiFramework;
  database?: Database;
  auth?: AuthProvider;
  linter?: Linter;
  deploy?: DeployTarget[];
  shadcn?: boolean;
  install?: boolean;
  git?: boolean;
}

function handleCancel<T>(value: T): Exclude<T, symbol> {
  if (isCancel(value)) {
    cancel("Scaffolding cancelled.");
    process.exit(0);
  }
  return value as Exclude<T, symbol>;
}

export async function runInteractivePrompts(
  partial: CliPromptInput,
  resolveTargetDir: (projectName: string) => string,
): Promise<ProjectConfig> {
  intro(pc.bgCyan(pc.black(" create-bunstack ")));

  const projectName =
    partial.projectName ??
    handleCancel(
      await text({
        message: "What is your project name?",
        placeholder: "my-bunstack-app",
        defaultValue: "my-bunstack-app",
        validate(value) {
          if (!value || !PROJECT_NAME_REGEX.test(value)) {
            return "Use lowercase letters, digits, hyphens, or underscores (must start with letter/digit).";
          }
          return undefined;
        },
      }),
    );

  const bundler: FrontendBundler =
    partial.bundler ??
    handleCancel(
      await select<FrontendBundler>({
        message: "Frontend bundler",
        initialValue: DEFAULT_CONFIG.bundler,
        options: [
          { value: "vite", label: "Vite", hint: "Fast HMR & rich plugin ecosystem" },
          { value: "bun", label: "Bun Fullstack Dev Server", hint: "Native Bun HTML bundler" },
        ],
      }),
    );

  const router: Router =
    partial.router ??
    handleCancel(
      await select<Router>({
        message: "Frontend router",
        initialValue: DEFAULT_CONFIG.router,
        options: [
          {
            value: "tanstack-router",
            label: "TanStack Router",
            hint: "Type-safe routing & search params",
          },
          { value: "react-router", label: "React Router", hint: "Classic React routing" },
        ],
      }),
    );

  const api: ApiFramework =
    partial.api ??
    handleCancel(
      await select<ApiFramework>({
        message: "API framework",
        initialValue: DEFAULT_CONFIG.api,
        options: [
          { value: "hono", label: "Hono", hint: "Ultrafast web standards framework" },
          { value: "elysia", label: "Elysia", hint: "Ergonomic end-to-end typed Bun framework" },
        ],
      }),
    );

  const database: Database =
    partial.database ??
    handleCancel(
      await select<Database>({
        message: "Database",
        initialValue: DEFAULT_CONFIG.database,
        options: [
          { value: "postgresql", label: "PostgreSQL", hint: "with Drizzle ORM" },
          { value: "sqlite", label: "SQLite", hint: "with Drizzle ORM (bun:sqlite)" },
          { value: "mongodb", label: "MongoDB", hint: "with Mongoose" },
          { value: "none", label: "None", hint: "No database setup" },
        ],
      }),
    );

  const orm = deriveOrm(database);

  let auth: AuthProvider;
  if (partial.auth !== undefined) {
    auth = partial.auth;
  } else {
    const authOptions: Array<{ value: AuthProvider; label: string; hint?: string }> = [];
    if (database !== "none") {
      authOptions.push({
        value: "better-auth",
        label: "Better Auth",
        hint: "Self-hosted TypeScript auth",
      });
    }
    authOptions.push(
      { value: "clerk", label: "Clerk", hint: "Managed authentication" },
      { value: "none", label: "None", hint: "Skip authentication" },
    );

    const defaultAuth: AuthProvider = database === "none" ? "none" : "better-auth";
    auth = handleCancel(
      await select<AuthProvider>({
        message: "Authentication",
        initialValue: defaultAuth,
        options: authOptions,
      }),
    );
  }

  const linter: Linter =
    partial.linter ??
    handleCancel(
      await select<Linter>({
        message: "Linter & formatter",
        initialValue: DEFAULT_CONFIG.linter,
        options: [
          { value: "biome", label: "Biome", hint: "Fast all-in-one linter & formatter" },
          { value: "oxlint", label: "oxlint", hint: "Blazing-fast Rust linter" },
          { value: "eslint", label: "ESLint", hint: "Pluggable JavaScript linter" },
        ],
      }),
    );

  const shadcn: boolean =
    partial.shadcn ??
    handleCancel(
      await confirm({
        message: "Add shadcn/ui component setup?",
        initialValue: DEFAULT_CONFIG.shadcn,
      }),
    );

  let deploy: DeployTarget[];
  if (partial.deploy !== undefined) {
    deploy = partial.deploy;
  } else {
    deploy = handleCancel(
      await multiselect<DeployTarget>({
        message: "Deployment targets",
        required: false,
        initialValues: DEFAULT_CONFIG.deploy,
        options: [{ value: "docker", label: "Docker", hint: "Dockerfile & docker-compose.yml" }],
      }),
    );
  }

  const git: boolean =
    partial.git ??
    handleCancel(
      await confirm({
        message: "Initialize a git repository?",
        initialValue: DEFAULT_CONFIG.git,
      }),
    );

  const install: boolean =
    partial.install ??
    handleCancel(
      await confirm({
        message: "Install dependencies with bun install?",
        initialValue: DEFAULT_CONFIG.install,
      }),
    );

  return {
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
    shadcn,
    install,
    git,
  };
}
