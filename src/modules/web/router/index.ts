import type { ScaffoldModule } from "../../../core/types.ts";
import { reactRouterModule } from "./react-router.ts";
import { tanstackRouterModule } from "./tanstack.ts";

export { reactRouterModule, tanstackRouterModule };

export const routerModules: ScaffoldModule[] = [tanstackRouterModule, reactRouterModule];
