import type { ScaffoldModule } from "../../core/types.ts";
import { biomeLinterModule } from "./biome.ts";
import { eslintLinterModule } from "./eslint.ts";
import { oxlintLinterModule } from "./oxlint.ts";

export { biomeLinterModule, eslintLinterModule, oxlintLinterModule };

export const linterModules: ScaffoldModule[] = [
  biomeLinterModule,
  oxlintLinterModule,
  eslintLinterModule,
];
