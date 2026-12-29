import { formatReproducibleCommand, type ProjectConfig } from "../schema.ts";
import { ProjectContext } from "./context.ts";
import type { ModulePhase, ScaffoldModule } from "./types.ts";
import { writeVirtualFs } from "./writer.ts";

export const PHASE_ORDER: readonly ModulePhase[] = [
  "base",
  "db",
  "auth",
  "api",
  "web",
  "ui",
  "linter",
  "deploy",
];

export interface ScaffoldOptions {
  overwrite?: boolean;
  skipInstall?: boolean;
  skipGit?: boolean;
  onFilesWritten?: (filesWritten: string[]) => void;
  onStep?: (label: string) => void;
}

export interface ScaffoldResult {
  filesWritten: string[];
  command: string;
  nextSteps: string[];
  appliedModules: string[];
}

async function runCommand(cmd: string[], cwd: string): Promise<void> {
  const proc = Bun.spawn(cmd, {
    cwd,
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`Command "${cmd.join(" ")}" exited with code ${exitCode}.`);
  }
}

async function readGitConfig(key: string, cwd: string): Promise<string> {
  const proc = Bun.spawn(["git", "config", "--get", key], {
    cwd,
    stdout: "pipe",
    stderr: "ignore",
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    return "";
  }
  return (await new Response(proc.stdout).text()).trim();
}

async function initGitWithInitialCommit(cwd: string): Promise<void> {
  await runCommand(["git", "init"], cwd);
  await runCommand(["git", "add", "-A"], cwd);

  const [userName, userEmail] = await Promise.all([
    readGitConfig("user.name", cwd),
    readGitConfig("user.email", cwd),
  ]);

  const commitCmd = ["git"];
  if (!userName) {
    commitCmd.push("-c", "user.name=create-bunstack");
  }
  if (!userEmail) {
    commitCmd.push("-c", "user.email=create-bunstack@users.noreply.github.com");
  }
  commitCmd.push("commit", "-m", "chore: initial commit", "--quiet");

  await runCommand(commitCmd, cwd);
}

export async function scaffoldProject(
  config: ProjectConfig,
  modules: ScaffoldModule[],
  options?: ScaffoldOptions,
): Promise<ScaffoldResult> {
  const ctx = new ProjectContext(config);

  const matchingModules = modules
    .filter((mod) => mod.when(config))
    .sort((a, b) => PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase));

  const appliedModules: string[] = [];
  for (const mod of matchingModules) {
    await mod.apply(ctx);
    appliedModules.push(mod.id);
  }

  const files = ctx.finalize();
  const filesWritten = await writeVirtualFs(config.targetDir, files, {
    overwrite: options?.overwrite,
  });
  options?.onFilesWritten?.(filesWritten);

  if (config.install && !options?.skipInstall) {
    options?.onStep?.("Installing dependencies...");
    await runCommand(["bun", "install"], config.targetDir);
  }

  if (config.git && !options?.skipGit) {
    options?.onStep?.("Initializing git repository and creating initial commit...");
    await initGitWithInitialCommit(config.targetDir);
  }

  return {
    filesWritten,
    command: formatReproducibleCommand(config),
    nextSteps: ctx.getNextSteps(),
    appliedModules,
  };
}
