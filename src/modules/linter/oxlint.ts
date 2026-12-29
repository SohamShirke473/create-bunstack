import type { ScaffoldModule } from "../../core/types.ts";

export const oxlintLinterModule: ScaffoldModule = {
  id: "linter-oxlint",
  name: "Linter & Formatter (Oxlint + Oxfmt)",
  phase: "linter",
  when: (c) => c.linter === "oxlint",
  apply(ctx) {
    ctx.addDevDep("", "oxlint");
    ctx.addDevDep("", "oxfmt");

    ctx.addScript("", "lint", "oxlint .");
    ctx.addScript("", "format", "oxfmt --write .");
    ctx.addScript("", "check", "oxlint . && oxfmt --check .");

    ctx.writeFile(
      ".oxlintrc.json",
      `${JSON.stringify(
        {
          $schema: "./node_modules/oxlint/configuration_schema.json",
          plugins: ["typescript", "react", "unicorn"],
          categories: {
            correctness: "error",
            suspicious: "warn",
          },
          rules: {},
          ignorePatterns: [
            "**/dist/**",
            "**/node_modules/**",
            "**/.turbo/**",
            "**/routeTree.gen.ts",
          ],
        },
        null,
        2,
      )}\n`,
    );

    ctx.writeFile(
      ".oxfmtrc.json",
      `${JSON.stringify(
        {
          printWidth: 100,
          semi: true,
          singleQuote: false,
          tabWidth: 2,
          ignorePatterns: [
            "**/dist/**",
            "**/node_modules/**",
            "**/.turbo/**",
            "**/routeTree.gen.ts",
          ],
        },
        null,
        2,
      )}\n`,
    );
  },
};
