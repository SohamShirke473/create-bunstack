import type { ScaffoldModule } from "../../core/types.ts";
import { drizzleDbModule } from "./drizzle.ts";
import { mongooseDbModule } from "./mongoose.ts";
import { sqliteDbModule } from "./sqlite.ts";

export { drizzleDbModule, mongooseDbModule, sqliteDbModule };

export const dbModules: ScaffoldModule[] = [drizzleDbModule, sqliteDbModule, mongooseDbModule];
