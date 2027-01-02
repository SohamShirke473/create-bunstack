import { z } from "zod";

export const FrontendBundlerSchema = z.enum(["vite", "bun"]);
export type FrontendBundler = z.infer<typeof FrontendBundlerSchema>;

export const RouterSchema = z.enum(["tanstack-router", "react-router"]);
export type Router = z.infer<typeof RouterSchema>;

export const ApiFrameworkSchema = z.enum(["hono", "elysia"]);
export type ApiFramework = z.infer<typeof ApiFrameworkSchema>;

export const DatabaseSchema = z.enum(["postgresql", "sqlite", "mongodb", "none"]);
export type Database = z.infer<typeof DatabaseSchema>;

export const OrmSchema = z.enum(["drizzle", "mongoose", "none"]);
export type Orm = z.infer<typeof OrmSchema>;

export const AuthProviderSchema = z.enum(["better-auth", "clerk", "none"]);
export type AuthProvider = z.infer<typeof AuthProviderSchema>;

export const LinterSchema = z.enum(["biome", "oxlint", "eslint"]);
export type Linter = z.infer<typeof LinterSchema>;

export const DeployTargetSchema = z.enum(["docker"]);
export type DeployTarget = z.infer<typeof DeployTargetSchema>;

export const PROJECT_NAME_REGEX = /^[a-z0-9][a-z0-9-_]*$/;

export const ProjectConfigSchema = z.object({
  projectName: z
    .string()
    .min(1, "Project name is required.")
    .regex(
      PROJECT_NAME_REGEX,
      "Project name must start with a lowercase letter or digit and contain only lowercase letters, digits, hyphens, and underscores.",
    ),
  targetDir: z.string().min(1, "Target directory is required."),
  bundler: FrontendBundlerSchema,
  router: RouterSchema,
  api: ApiFrameworkSchema,
  database: DatabaseSchema,
  orm: OrmSchema,
  auth: AuthProviderSchema,
  linter: LinterSchema,
  deploy: z.array(DeployTargetSchema),
  shadcn: z.boolean(),
  install: z.boolean(),
  git: z.boolean(),
});

export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

export const DEFAULT_CONFIG: Omit<ProjectConfig, "projectName" | "targetDir" | "orm"> = {
  bundler: "vite",
  router: "tanstack-router",
  api: "hono",
  database: "postgresql",
  auth: "better-auth",
  linter: "biome",
  deploy: ["docker"],
  shadcn: true,
  install: true,
  git: true,
};

export function deriveOrm(database: Database): Orm {
  switch (database) {
    case "postgresql":
    case "sqlite":
      return "drizzle";
    case "mongodb":
      return "mongoose";
    case "none":
      return "none";
  }
}

export function resolveAndValidateConfig(
  input: Partial<ProjectConfig> & { projectName: string; targetDir: string },
): ProjectConfig {
  const database: Database = input.database ?? DEFAULT_CONFIG.database;
  const orm: Orm = input.orm ?? deriveOrm(database);
  const auth: AuthProvider = input.auth ?? (database === "none" ? "none" : DEFAULT_CONFIG.auth);

  const merged = {
    projectName: input.projectName,
    targetDir: input.targetDir,
    bundler: input.bundler ?? DEFAULT_CONFIG.bundler,
    router: input.router ?? DEFAULT_CONFIG.router,
    api: input.api ?? DEFAULT_CONFIG.api,
    database,
    orm,
    auth,
    linter: input.linter ?? DEFAULT_CONFIG.linter,
    deploy: input.deploy ?? DEFAULT_CONFIG.deploy,
    shadcn: input.shadcn ?? DEFAULT_CONFIG.shadcn,
    install: input.install ?? DEFAULT_CONFIG.install,
    git: input.git ?? DEFAULT_CONFIG.git,
  };

  const parsed = ProjectConfigSchema.safeParse(merged);
  if (!parsed.success) {
    const messages = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    });
    throw new Error(`Invalid project configuration:\n- ${messages.join("\n- ")}`);
  }

  const config = parsed.data;
  const expectedOrm = deriveOrm(config.database);
  if (config.orm !== expectedOrm) {
    throw new Error(
      `Incompatible database/ORM combination: database "${config.database}" requires ORM "${expectedOrm}", got "${config.orm}".`,
    );
  }

  if (config.auth === "better-auth" && config.database === "none") {
    throw new Error(
      `Incompatible auth/database combination: "better-auth" requires a database. Choose --database postgresql, --database sqlite, or --database mongodb, or switch to --auth clerk / --auth none.`,
    );
  }

  return config;
}

export function formatReproducibleCommand(config: ProjectConfig): string {
  const args: string[] = [
    "bunx create-bunstack",
    config.projectName,
    `--bundler ${config.bundler}`,
    `--router ${config.router}`,
    `--api ${config.api}`,
    `--database ${config.database}`,
    `--orm ${config.orm}`,
    `--auth ${config.auth}`,
    `--linter ${config.linter}`,
  ];

  if (config.deploy.length > 0) {
    args.push(`--deploy ${config.deploy.join(",")}`);
  } else {
    args.push("--no-deploy");
  }

  args.push(config.shadcn ? "--shadcn" : "--no-shadcn");
  args.push(config.install ? "--install" : "--no-install");
  args.push(config.git ? "--git" : "--no-git");

  return args.join(" ");
}
