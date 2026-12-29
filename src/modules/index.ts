import type { ScaffoldModule } from "../core/types.ts";
import { apiModules } from "./api/index.ts";
import { authModules } from "./auth/index.ts";
import { baseModule } from "./base/index.ts";
import { dbModules } from "./db/index.ts";
import { deployModules } from "./deploy/index.ts";
import { linterModules } from "./linter/index.ts";
import { webModules } from "./web/index.ts";

export function getAllModules(): ScaffoldModule[] {
  return [
    baseModule,
    ...dbModules,
    ...authModules,
    ...apiModules,
    ...webModules,
    ...linterModules,
    ...deployModules,
  ];
}
