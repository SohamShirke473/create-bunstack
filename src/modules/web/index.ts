import type { ScaffoldModule } from "../../core/types.ts";
import { bundlerModules } from "./bundler/index.ts";
import { routerModules } from "./router/index.ts";
import { rpcModules } from "./rpc/index.ts";
import { uiModules } from "./ui/index.ts";

export { bundlerModules, routerModules, rpcModules, uiModules };

export const webModules: ScaffoldModule[] = [
  ...bundlerModules,
  ...rpcModules,
  ...routerModules,
  ...uiModules,
];
