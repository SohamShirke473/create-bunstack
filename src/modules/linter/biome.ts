import type { ScaffoldModule } from "../../core/types.ts";

export const biomeLinterModule: ScaffoldModule = {
  id: "linter-biome",
  name: "Linter & Formatter (Biome)",
  phase: "linter",
  when: (c) => c.linter === "biome",
  apply(ctx) {
    ctx.addDevDep("", "@biomejs/biome");

    ctx.addScript("", "lint", "biome lint .");
    ctx.addScript("", "format", "biome format --write .");
    ctx.addScript("", "check", "biome check .");

    ctx.writeFile(
      "biome.json",
      `${JSON.stringify(
        {
          $schema: "./node_modules/@biomejs/biome/configuration_schema.json",
          vcs: {
            enabled: true,
            clientKind: "git",
            useIgnoreFile: true,
          },
          files: {
            ignoreUnknown: false,
            includes: ["**", "!**/dist", "!**/node_modules", "!**/.turbo", "!**/routeTree.gen.ts"],
          },
          formatter: {
            enabled: true,
            indentStyle: "space",
            indentWidth: 2,
            lineWidth: 100,
          },
          linter: {
            enabled: true,
            rules: {
              preset: "recommended",
            },
          },
          javascript: {
            formatter: {
              quoteStyle: "double",
              semicolons: "always",
            },
          },
          css: {
            parser: {
              tailwindDirectives: true,
            },
          },
        },
        null,
        2,
      )}\n`,
    );
  },
};
