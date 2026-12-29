import type { ScaffoldModule } from "../../core/types.ts";
import { dockerDeployModule } from "./docker.ts";

export { dockerDeployModule };

export const deployModules: ScaffoldModule[] = [dockerDeployModule];
