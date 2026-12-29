import { resolveVersion } from "../catalog.ts";
import type { ProjectConfig } from "../schema.ts";
import type {
  ApiEnvField,
  ApiSetupHook,
  EnvVarEntry,
  PackageExportValue,
  PackageJsonShape,
  TurboTaskConfig,
  WebEnvField,
  WebNavHook,
  WebProviderHook,
  WebRouteEntry,
} from "./types.ts";

function normalizePath(relPath: string): string {
  return relPath
    .replaceAll("\\", "/")
    .replace(/^(\.\/)+/, "")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/");
}

function normalizeDir(dir: string): string {
  const cleaned = normalizePath(dir).replace(/\/+$/, "");
  return cleaned === "." ? "" : cleaned;
}

function sortRecord<T>(record: Record<string, T>): Record<string, T> {
  const sorted: Record<string, T> = {};
  for (const key of Object.keys(record).sort()) {
    const value = record[key];
    if (value !== undefined) {
      sorted[key] = value;
    }
  }
  return sorted;
}

function packageJsonPath(dir: string): string {
  const norm = normalizeDir(dir);
  return norm.length === 0 ? "package.json" : `${norm}/package.json`;
}

function mergeStringArray(a?: string[], b?: string[]): string[] | undefined {
  if (!a && !b) {
    return undefined;
  }
  return [...new Set([...(a ?? []), ...(b ?? [])])];
}

function mergeTurboTask(existing: TurboTaskConfig, incoming: TurboTaskConfig): TurboTaskConfig {
  const merged: TurboTaskConfig = {
    ...existing,
    ...incoming,
  };

  for (const key of ["dependsOn", "inputs", "outputs", "env"] as const) {
    const mergedArr = mergeStringArray(existing[key], incoming[key]);
    if (mergedArr !== undefined) {
      merged[key] = mergedArr;
    }
  }

  return merged;
}

export class ProjectContext {
  readonly config: ProjectConfig;
  private readonly files = new Map<string, string>();
  private readonly packages = new Map<string, PackageJsonShape>();
  private readonly turboTasks = new Map<string, TurboTaskConfig>();
  private readonly turboGlobalEnv = new Set<string>();
  private readonly envVars = new Map<string, EnvVarEntry>();
  private readonly apiEnvFields = new Map<string, ApiEnvField>();
  private readonly apiSetupHooks: ApiSetupHook[] = [];
  private readonly webProviders: WebProviderHook[] = [];
  private readonly webNavHooks: WebNavHook[] = [];
  private readonly webRoutes: WebRouteEntry[] = [];
  private readonly webEnvFields = new Map<string, WebEnvField>();
  private readonly nextStepsList: string[] = [];

  constructor(config: ProjectConfig) {
    this.config = config;
  }

  writeFile(relPath: string, content: string): void {
    this.files.set(normalizePath(relPath), content);
  }

  appendFile(relPath: string, content: string): void {
    const norm = normalizePath(relPath);
    const existing = this.files.get(norm) ?? "";
    this.files.set(norm, existing + content);
  }

  readFile(relPath: string): string | undefined {
    return this.files.get(normalizePath(relPath));
  }

  hasFile(relPath: string): boolean {
    const norm = normalizePath(relPath);
    if (this.files.has(norm)) {
      return true;
    }
    if (norm === "package.json") {
      return this.packages.has("");
    }
    if (norm.endsWith("/package.json")) {
      const dir = norm.slice(0, -"/package.json".length);
      return this.packages.has(dir);
    }
    return false;
  }

  ensurePackage(dir: string, init: Partial<PackageJsonShape>): void {
    const normDir = normalizeDir(dir);
    const existing = this.packages.get(normDir) ?? {};
    const merged: PackageJsonShape = {
      ...existing,
      ...init,
    };

    if (existing.scripts || init.scripts) {
      merged.scripts = { ...existing.scripts, ...init.scripts };
    }
    if (existing.dependencies || init.dependencies) {
      merged.dependencies = { ...existing.dependencies, ...init.dependencies };
    }
    if (existing.devDependencies || init.devDependencies) {
      merged.devDependencies = { ...existing.devDependencies, ...init.devDependencies };
    }
    if (existing.peerDependencies || init.peerDependencies) {
      merged.peerDependencies = { ...existing.peerDependencies, ...init.peerDependencies };
    }
    if (existing.exports || init.exports) {
      merged.exports = { ...existing.exports, ...init.exports };
    }

    this.packages.set(normDir, merged);
  }

  listPackages(): string[] {
    return [...this.packages.keys()].sort();
  }

  addDep(dir: string, pkg: string, version?: string): void {
    const normDir = normalizeDir(dir);
    const resolved = resolveVersion(pkg, version);
    const existing = this.packages.get(normDir) ?? {};
    this.packages.set(normDir, {
      ...existing,
      dependencies: {
        ...existing.dependencies,
        [pkg]: resolved,
      },
    });
  }

  addDevDep(dir: string, pkg: string, version?: string): void {
    const normDir = normalizeDir(dir);
    const resolved = resolveVersion(pkg, version);
    const existing = this.packages.get(normDir) ?? {};
    this.packages.set(normDir, {
      ...existing,
      devDependencies: {
        ...existing.devDependencies,
        [pkg]: resolved,
      },
    });
  }

  addPeerDep(dir: string, pkg: string, version?: string): void {
    const normDir = normalizeDir(dir);
    const resolved = resolveVersion(pkg, version);
    const existing = this.packages.get(normDir) ?? {};
    this.packages.set(normDir, {
      ...existing,
      peerDependencies: {
        ...existing.peerDependencies,
        [pkg]: resolved,
      },
    });
  }

  addScript(dir: string, name: string, command: string): void {
    const normDir = normalizeDir(dir);
    const existing = this.packages.get(normDir) ?? {};
    this.packages.set(normDir, {
      ...existing,
      scripts: {
        ...existing.scripts,
        [name]: command,
      },
    });
  }

  addExport(dir: string, exportKey: string, value: PackageExportValue): void {
    const normDir = normalizeDir(dir);
    const existing = this.packages.get(normDir) ?? {};
    this.packages.set(normDir, {
      ...existing,
      exports: {
        ...existing.exports,
        [exportKey]: value,
      },
    });
  }

  addTurboTask(name: string, config: TurboTaskConfig): void {
    const existing = this.turboTasks.get(name);
    this.turboTasks.set(
      name,
      existing ? mergeTurboTask(existing, config) : mergeTurboTask({}, config),
    );
  }

  addTurboGlobalEnv(envKey: string): void {
    this.turboGlobalEnv.add(envKey);
  }

  addEnvVar(entry: EnvVarEntry): void {
    this.envVars.set(entry.key, entry);
  }

  getEnvVars(): EnvVarEntry[] {
    return [...this.envVars.values()].map((entry) => ({ ...entry }));
  }

  addApiEnvField(key: string, zodExpr: string): void {
    this.apiEnvFields.set(key, { key, zodExpr });
  }

  getApiEnvFields(): ApiEnvField[] {
    return [...this.apiEnvFields.values()].map((field) => ({ ...field }));
  }

  addApiSetupHook(hook: ApiSetupHook): void {
    this.apiSetupHooks.push({
      ...(hook.imports ? { imports: [...hook.imports] } : {}),
      ...(hook.middleware ? { middleware: [...hook.middleware] } : {}),
      ...(hook.routes ? { routes: [...hook.routes] } : {}),
    });
  }

  getApiSetupHooks(): ApiSetupHook[] {
    return this.apiSetupHooks.map((hook) => ({
      ...(hook.imports ? { imports: [...hook.imports] } : {}),
      ...(hook.middleware ? { middleware: [...hook.middleware] } : {}),
      ...(hook.routes ? { routes: [...hook.routes] } : {}),
    }));
  }

  addWebProvider(hook: WebProviderHook): void {
    this.webProviders.push({ ...hook });
  }

  getWebProviders(): WebProviderHook[] {
    return this.webProviders.map((hook) => ({ ...hook }));
  }

  addWebNavHook(hook: WebNavHook): void {
    this.webNavHooks.push({ ...hook });
  }

  getWebNavHooks(): WebNavHook[] {
    return this.webNavHooks.map((hook) => ({ ...hook }));
  }

  addWebRoute(route: WebRouteEntry): void {
    const existingIndex = this.webRoutes.findIndex((r) => r.path === route.path);
    if (existingIndex >= 0) {
      this.webRoutes[existingIndex] = { ...route };
    } else {
      this.webRoutes.push({ ...route });
    }
  }

  getWebRoutes(): WebRouteEntry[] {
    return this.webRoutes.map((route) => ({ ...route }));
  }

  addWebEnvField(field: WebEnvField): void {
    this.webEnvFields.set(field.name, { ...field });
  }

  getWebEnvFields(): WebEnvField[] {
    return [...this.webEnvFields.values()].map((field) => ({ ...field }));
  }

  addNextStep(step: string): void {
    if (!this.nextStepsList.includes(step)) {
      this.nextStepsList.push(step);
    }
  }

  getNextSteps(): string[] {
    return [...this.nextStepsList];
  }

  finalize(): Map<string, string> {
    const output = new Map<string, string>();

    for (const [path, content] of this.files) {
      output.set(path, content);
    }

    for (const [dir, pkg] of this.packages) {
      const path = packageJsonPath(dir);
      let basePkg: PackageJsonShape = {};
      const existingContent = output.get(path);
      if (existingContent !== undefined) {
        basePkg = JSON.parse(existingContent) as PackageJsonShape;
      }

      const merged: PackageJsonShape = {
        ...basePkg,
        ...pkg,
      };

      const scripts = { ...basePkg.scripts, ...pkg.scripts };
      if (Object.keys(scripts).length > 0) {
        merged.scripts = scripts;
      }

      const deps = { ...basePkg.dependencies, ...pkg.dependencies };
      if (Object.keys(deps).length > 0) {
        merged.dependencies = sortRecord(deps);
      }

      const devDeps = { ...basePkg.devDependencies, ...pkg.devDependencies };
      if (Object.keys(devDeps).length > 0) {
        merged.devDependencies = sortRecord(devDeps);
      }

      const peerDeps = { ...basePkg.peerDependencies, ...pkg.peerDependencies };
      if (Object.keys(peerDeps).length > 0) {
        merged.peerDependencies = sortRecord(peerDeps);
      }

      const exportsField = { ...basePkg.exports, ...pkg.exports };
      if (Object.keys(exportsField).length > 0) {
        merged.exports = exportsField;
      }

      output.set(path, `${JSON.stringify(merged, null, 2)}\n`);
    }

    if (this.turboTasks.size > 0 || this.turboGlobalEnv.size > 0) {
      const turboPath = "turbo.json";
      let baseTurbo: Record<string, unknown> = {
        $schema: "https://turbo.build/schema.json",
        ui: "tui",
      };
      const existingTurbo = output.get(turboPath);
      if (existingTurbo !== undefined) {
        baseTurbo = JSON.parse(existingTurbo) as Record<string, unknown>;
      }

      const existingTasks = (baseTurbo.tasks as Record<string, TurboTaskConfig> | undefined) ?? {};
      const mergedTasks: Record<string, TurboTaskConfig> = { ...existingTasks };
      for (const [name, cfg] of this.turboTasks) {
        mergedTasks[name] = mergedTasks[name]
          ? mergeTurboTask(mergedTasks[name], cfg)
          : mergeTurboTask({}, cfg);
      }

      const existingGlobalEnv = (baseTurbo.globalEnv as string[] | undefined) ?? [];
      const mergedGlobalEnv = [...new Set([...existingGlobalEnv, ...this.turboGlobalEnv])].sort();

      const turboJson: Record<string, unknown> = {
        ...baseTurbo,
        ...(mergedGlobalEnv.length > 0 ? { globalEnv: mergedGlobalEnv } : {}),
        tasks: sortRecord(mergedTasks),
      };

      output.set(turboPath, `${JSON.stringify(turboJson, null, 2)}\n`);
    }

    if (this.envVars.size > 0) {
      const scopes: Array<{ scope: EnvVarEntry["scope"]; title: string }> = [
        { scope: "root", title: "Root" },
        { scope: "api", title: "API (apps/api)" },
        { scope: "web", title: "Web (apps/web)" },
      ];

      const sections: string[] = [];
      for (const { scope, title } of scopes) {
        const entries = [...this.envVars.values()]
          .filter((e) => e.scope === scope)
          .sort((a, b) => a.key.localeCompare(b.key));
        if (entries.length === 0) {
          continue;
        }
        const lines: string[] = [`# ${title}`];
        for (const entry of entries) {
          if (entry.comment && entry.required) {
            lines.push(`# ${entry.comment} (required)`);
          } else if (entry.comment) {
            lines.push(`# ${entry.comment}`);
          } else if (entry.required) {
            lines.push("# required");
          }
          lines.push(`${entry.key}=${entry.defaultValue}`);
        }
        sections.push(lines.join("\n"));
      }

      output.set(".env.example", `${sections.join("\n\n")}\n`);
    }

    const sortedOutput = new Map<string, string>();
    for (const key of [...output.keys()].sort()) {
      const value = output.get(key);
      if (value !== undefined) {
        sortedOutput.set(key, value);
      }
    }

    return sortedOutput;
  }
}
