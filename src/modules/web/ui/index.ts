import type { ScaffoldModule } from "../../../core/types.ts";
import { plainCssUiModule, shadcnUiModule } from "./shadcn.ts";

export { plainCssUiModule, shadcnUiModule };

export const uiModules: ScaffoldModule[] = [shadcnUiModule, plainCssUiModule];
