import type { ScaffoldModule } from "../../core/types.ts";

export const eslintLinterModule: ScaffoldModule = {
  id: "linter-eslint",
  name: "Linter & Formatter (ESLint + Prettier)",
  phase: "linter",
  when: (c) => c.linter === "eslint",
  apply(ctx) {
    ctx.addDevDep("", "eslint");
    ctx.addDevDep("", "@eslint/js");
    ctx.addDevDep("", "typescript-eslint");
    ctx.addDevDep("", "eslint-plugin-react-hooks");
    ctx.addDevDep("", "globals");
    ctx.addDevDep("", "prettier");

    // typescript-eslint@8.x does not support TypeScript 7.x yet; pin TS 6.x across workspaces.
    for (const pkgDir of ctx.listPackages()) {
      ctx.addDevDep(pkgDir, "typescript", "^6.0.3");
    }

    ctx.addScript("", "lint", "eslint .");
    ctx.addScript("", "format", "prettier --write .");
    ctx.addScript("", "check", "eslint . && prettier --check .");

    ctx.writeFile(
      "eslint.config.js",
      `import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default [
  {
    ignores: ["**/dist/**", "**/node_modules/**", "**/.turbo/**", "**/routeTree.gen.ts"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
];
`,
    );

    ctx.writeFile(
      ".prettierrc",
      `${JSON.stringify(
        {
          semi: true,
          singleQuote: false,
          tabWidth: 2,
          printWidth: 100,
        },
        null,
        2,
      )}\n`,
    );

    ctx.writeFile(
      ".prettierignore",
      `dist
node_modules
.turbo
bun.lock
**/routeTree.gen.ts
`,
    );
  },
};
