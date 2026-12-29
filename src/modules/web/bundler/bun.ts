import type { ProjectContext } from "../../../core/context.ts";
import type { ScaffoldModule } from "../../../core/types.ts";
import { setupWebBase } from "../common.ts";

function buildBunfigToml(hasShadcn: boolean): string {
  const lines = ["[serve.static]", `env = "BUN_PUBLIC_*"`];
  if (hasShadcn) {
    lines.push(`plugins = ["bun-plugin-tailwind"]`);
  }
  return `${lines.join("\n")}\n`;
}

function buildBunServerFile(): string {
  return `import index from "../index.html";

const API_URL = process.env.API_URL ?? "http://localhost:3001";
const PORT = Number(process.env.WEB_PORT ?? 3000);

const STRIPPED_RESPONSE_HEADERS = [
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
];

async function proxyToApi(req: Request): Promise<Response> {
  const incomingUrl = new URL(req.url);
  const targetUrl = new URL(\`\${incomingUrl.pathname}\${incomingUrl.search}\`, API_URL);

  const headers = new Headers(req.headers);
  headers.delete("host");
  headers.set("x-forwarded-host", incomingUrl.host);
  headers.set("x-forwarded-proto", incomingUrl.protocol.replace(/:$/, ""));

  const hasBody = req.method !== "GET" && req.method !== "HEAD";

  try {
    const upstreamResponse = await fetch(targetUrl, {
      method: req.method,
      headers,
      redirect: "manual",
      ...(hasBody ? { body: req.body } : {}),
    });

    const responseHeaders = new Headers(upstreamResponse.headers);
    for (const header of STRIPPED_RESPONSE_HEADERS) {
      responseHeaders.delete(header);
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("[web] Upstream API proxy error:", error);
    return Response.json({ error: "Upstream API unavailable" }, { status: 502 });
  }
}

const server = Bun.serve({
  port: PORT,
  routes: {
    "/api/*": proxyToApi,
    "/*": index,
  },
  development:
    process.env.NODE_ENV !== "production"
      ? {
          hmr: true,
          console: true,
        }
      : false,
});

const shutdown = () => {
  server.stop();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(\`[web] Bun server listening on http://localhost:\${server.port}\`);
`;
}

function buildBunBuildFile(hasShadcn: boolean): string {
  const pluginImport = hasShadcn ? `import tailwind from "bun-plugin-tailwind";\n` : "";
  const pluginsOption = hasShadcn ? `\n  plugins: [tailwind],` : "";

  return `import { rmSync } from "node:fs";
${pluginImport}
rmSync("./dist", { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: ["./index.html"],
  outdir: "./dist",
  publicPath: "/",${pluginsOption}
  env: "BUN_PUBLIC_*",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  minify: true,
  target: "browser",
  sourcemap: "linked",
});

if (!result.success) {
  for (const message of result.logs) {
    console.error(message);
  }
  process.exit(1);
}
`;
}

function buildBunTsConfig(hasShadcn: boolean): string {
  const paths: Record<string, string[]> = {
    "@/*": ["./src/*"],
  };
  if (hasShadcn) {
    paths["@workspace/ui/*"] = ["../../packages/ui/src/*"];
  }

  return `${JSON.stringify(
    {
      extends: "../../tsconfig.base.json",
      compilerOptions: {
        jsx: "react-jsx",
        lib: ["ESNext", "DOM", "DOM.Iterable"],
        types: ["bun"],
        paths,
      },
      include: ["src", "build.ts"],
    },
    null,
    2,
  )}\n`;
}

export const bunBundlerModule: ScaffoldModule = {
  id: "web-bundler-bun",
  name: "Frontend Bundler (Bun HTML Bundler)",
  phase: "web",
  when: (c) => c.bundler === "bun",
  apply(ctx: ProjectContext): void {
    const hasTanstackRouter = ctx.config.router === "tanstack-router";
    const hasShadcn = ctx.config.shadcn;

    setupWebBase(ctx);

    ctx.addDevDep("apps/web", "@types/bun");
    if (hasShadcn) {
      ctx.addDevDep("apps/web", "tailwindcss");
      ctx.addDevDep("apps/web", "bun-plugin-tailwind");
    }
    if (hasTanstackRouter) {
      ctx.addDevDep("apps/web", "@tanstack/router-cli");
    }

    ctx.addScript(
      "apps/web",
      "dev",
      hasTanstackRouter
        ? "bunx tsr generate && bun --env-file=../../.env --hot src/server.ts"
        : "bun --env-file=../../.env --hot src/server.ts",
    );
    ctx.addScript(
      "apps/web",
      "build",
      hasTanstackRouter ? "bunx tsr generate && bun run build.ts" : "bun run build.ts",
    );
    ctx.addScript("apps/web", "start", "bun --env-file=../../.env run src/server.ts");
    ctx.addScript("apps/web", "typecheck", "tsc --noEmit");
    ctx.addScript("apps/web", "clean", "rm -rf dist");

    ctx.writeFile("apps/web/bunfig.toml", buildBunfigToml(hasShadcn));
    ctx.writeFile("apps/web/src/bun-env.d.ts", `declare module "*.css";\n`);
    ctx.writeFile("apps/web/src/server.ts", buildBunServerFile());
    ctx.writeFile("apps/web/build.ts", buildBunBuildFile(hasShadcn));
    ctx.writeFile("apps/web/tsconfig.json", buildBunTsConfig(hasShadcn));
  },
};
