import type { ScaffoldModule } from "../../core/types.ts";
import { drizzleDbModule } from "./drizzle.ts";
import { mongooseDbModule } from "./mongoose.ts";

export { drizzleDbModule, mongooseDbModule };

export const dbModules: ScaffoldModule[] = [drizzleDbModule, mongooseDbModule];
