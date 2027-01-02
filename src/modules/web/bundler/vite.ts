import type { ProjectContext } from "../../../core/context.ts";
import type { ScaffoldModule } from "../../../core/types.ts";
import { setupWebBase } from "../common.ts";

function buildViteConfig(ctx: ProjectContext): string {
  const hasTanstackRouter = ctx.config.router === "tanstack-router";
  const hasShadcn = ctx.config.shadcn;

  const imports: string[] = [];
  if (hasShadcn) {
    imports.push(`import tailwindcss from "@tailwindcss/vite";`);
  }
  if (hasTanstackRouter) {
    imports.push(`import { tanstackRouter } from "@tanstack/router-plugin/vite";`);
  }
  imports.push(`import react from "@vitejs/plugin-react";`);
  imports.push(`import { defineConfig, loadEnv } from "vite";`);

  const plugins: string[] = [];
  if (hasTanstackRouter) {
    plugins.push(`      tanstackRouter({ target: "react", autoCodeSplitting: true }),`);
  }
  plugins.push(`      react(),`);
  if (hasShadcn) {
    plugins.push(`      tailwindcss(),`);
  }

  return `${imports.join("\n")}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, "../..", "");
  const apiTarget = env.API_URL || "http://localhost:3001";

  return {
    envDir: "../..",
    plugins: [
${plugins.join("\n")}
    ],
    resolve: {
      alias: {
        "@": decodeURIComponent(new URL("./src", import.meta.url).pathname).replace(
          /^\\/([A-Za-z]:)/,
          "$1",
        ),
      },
    },
    server: {
      port: 3000,
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
          xfwd: true,
        },
      },
    },
  };
});
`;
}

function buildViteTsConfig(hasShadcn: boolean, needsBunTypes: boolean): string {
  const paths: Record<string, string[]> = {
    "@/*": ["./src/*"],
  };
  if (hasShadcn) {
    paths["@workspace/ui/*"] = ["../../packages/ui/src/*"];
  }

  const types = needsBunTypes ? ["vite/client", "bun"] : ["vite/client"];

  return `${JSON.stringify(
    {
      extends: "../../tsconfig.base.json",
      compilerOptions: {
        jsx: "react-jsx",
        lib: ["ESNext", "DOM", "DOM.Iterable"],
        types,
        paths,
      },
      include: ["src", "vite.config.ts"],
    },
    null,
    2,
  )}\n`;
}

export const viteBundlerModule: ScaffoldModule = {
  id: "web-bundler-vite",
  name: "Frontend Bundler (Vite)",
  phase: "web",
  when: (c) => c.bundler === "vite",
  apply(ctx: ProjectContext): void {
    setupWebBase(ctx);

    ctx.addDevDep("apps/web", "vite");
    ctx.addDevDep("apps/web", "@vitejs/plugin-react");

    const needsBunTypes = ctx.config.database === "sqlite";
    if (needsBunTypes) {
      ctx.addDevDep("apps/web", "@types/bun");
    }

    if (ctx.config.shadcn) {
      ctx.addDevDep("apps/web", "tailwindcss");
      ctx.addDevDep("apps/web", "@tailwindcss/vite");
    }
    if (ctx.config.router === "tanstack-router") {
      ctx.addDevDep("apps/web", "@tanstack/router-plugin");
    }

    ctx.addScript("apps/web", "dev", "vite --port 3000");
    ctx.addScript("apps/web", "build", "vite build");
    ctx.addScript("apps/web", "preview", "vite preview --port 3000");
    ctx.addScript("apps/web", "typecheck", "tsc --noEmit");
    ctx.addScript("apps/web", "clean", "rm -rf dist");

    ctx.writeFile("apps/web/vite.config.ts", buildViteConfig(ctx));
    ctx.writeFile("apps/web/tsconfig.json", buildViteTsConfig(ctx.config.shadcn, needsBunTypes));
  },
};
