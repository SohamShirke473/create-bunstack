import type { ScaffoldModule } from "../../core/types.ts";
import { elysiaApiModule } from "./elysia.ts";
import { honoApiModule } from "./hono.ts";

export { elysiaApiModule, honoApiModule };

export const apiModules: ScaffoldModule[] = [honoApiModule, elysiaApiModule];
