import type { ScaffoldModule } from "../../../core/types.ts";
import { bunBundlerModule } from "./bun.ts";
import { viteBundlerModule } from "./vite.ts";

export { bunBundlerModule, viteBundlerModule };

export const bundlerModules: ScaffoldModule[] = [viteBundlerModule, bunBundlerModule];
