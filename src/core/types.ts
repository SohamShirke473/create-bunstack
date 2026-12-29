import type { ProjectConfig } from "../schema.ts";
import type { ProjectContext } from "./context.ts";

export type ModulePhase = "base" | "db" | "auth" | "api" | "web" | "ui" | "linter" | "deploy";

export type PackageExportValue = string | Record<string, string>;

export interface PackageJsonShape {
  name?: string;
  version?: string;
  private?: boolean;
  type?: "module" | "commonjs";
  packageManager?: string;
  workspaces?: string[] | { packages: string[]; catalog?: Record<string, string> };
  main?: string;
  module?: string;
  types?: string;
  bin?: string | Record<string, string>;
  exports?: Record<string, PackageExportValue>;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  engines?: Record<string, string>;
  [key: string]: unknown;
}

export interface TurboTaskConfig {
  dependsOn?: string[];
  inputs?: string[];
  outputs?: string[];
  cache?: boolean;
  persistent?: boolean;
  env?: string[];
  [key: string]: unknown;
}

export interface EnvVarEntry {
  key: string;
  defaultValue: string;
  comment?: string;
  scope: "root" | "api" | "web";
  required?: boolean;
}

export interface ApiEnvField {
  key: string;
  zodExpr: string;
}

export interface ApiSetupHook {
  imports?: string[];
  middleware?: string[];
  routes?: string[];
}

export interface WebProviderHook {
  importLine: string;
  wrapperOpen: string;
  wrapperClose: string;
  insideRouter?: boolean;
}

export interface WebNavHook {
  importLine?: string;
  headerRightJsx?: string;
}

export interface WebRouteEntry {
  path: string;
  fileBasename: string;
  importPath: string;
  componentName: string;
  navLabel?: string;
}

export interface WebEnvField {
  name: string;
  envSuffix: string;
  zodExpr: string;
}

export interface ScaffoldModule {
  id: string;
  name: string;
  phase: ModulePhase;
  when(config: ProjectConfig): boolean;
  apply(ctx: ProjectContext): void | Promise<void>;
}
