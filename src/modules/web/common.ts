import type { ProjectContext } from "../../core/context.ts";

function buildIndexHtml(projectName: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${projectName}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./src/main.tsx"></script>
  </body>
</html>
`;
}

function buildQueryClientFile(): string {
  return `import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});
`;
}

function buildQueriesFile(): string {
  return `import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateItemInput } from "@workspace/shared";
import { createItemRequest, fetchHealth, fetchItems } from "./api";

export const queryKeys = {
  health: ["health"] as const,
  items: ["items"] as const,
};

export function useHealthQuery() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: fetchHealth,
  });
}

export function useItemsQuery() {
  return useQuery({
    queryKey: queryKeys.items,
    queryFn: fetchItems,
  });
}

export function useCreateItemMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateItemInput) => createItemRequest(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.items });
    },
  });
}
`;
}

function buildWebEnvFile(ctx: ProjectContext): string {
  const isVite = ctx.config.bundler === "vite";
  const prefix = isVite ? "VITE_" : "BUN_PUBLIC_";
  const extraFields = ctx.getWebEnvFields();

  const schemaLines = [
    `  apiUrl: z.string().optional().default(""),`,
    ...extraFields.map((field) => `  ${field.name}: ${field.zodExpr},`),
  ];

  const rawLines = isVite
    ? [
        `  apiUrl: import.meta.env.VITE_API_URL,`,
        ...extraFields.map(
          (field) => `  ${field.name}: import.meta.env.${prefix}${field.envSuffix},`,
        ),
      ]
    : [
        `  apiUrl: typeof process !== "undefined" ? process.env.BUN_PUBLIC_API_URL : undefined,`,
        ...extraFields.map(
          (field) =>
            `  ${field.name}: typeof process !== "undefined" ? process.env.${prefix}${field.envSuffix} : undefined,`,
        ),
      ];

  return `import { parseEnv } from "@workspace/shared";
import { z } from "zod";

const webEnvSchema = z.object({
${schemaLines.join("\n")}
});

export const webEnv = parseEnv(webEnvSchema, {
${rawLines.join("\n")}
});

export function getApiBaseUrl(): string {
  return webEnv.apiUrl || "";
}

export function getApiOrigin(): string {
  return (
    webEnv.apiUrl ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3001")
  );
}
`;
}

export function setupWebBase(ctx: ProjectContext): void {
  ctx.ensurePackage("apps/web", {
    name: "@workspace/web",
    version: "0.1.0",
    private: true,
    type: "module",
  });

  ctx.addDep("apps/web", "react");
  ctx.addDep("apps/web", "react-dom");
  ctx.addDep("apps/web", "@tanstack/react-query");
  ctx.addDep("apps/web", "@workspace/shared", "workspace:*");
  ctx.addDep("apps/web", "zod");

  ctx.addDevDep("apps/web", "@types/react");
  ctx.addDevDep("apps/web", "@types/react-dom");
  ctx.addDevDep("apps/web", "typescript");
  ctx.addDevDep("apps/web", "@workspace/api", "workspace:*");

  if (ctx.config.bundler === "vite") {
    ctx.addEnvVar({
      key: "VITE_API_URL",
      defaultValue: "",
      scope: "web",
      comment: "Optional API base URL override (defaults to same-origin /api proxy)",
    });
  } else {
    ctx.addEnvVar({
      key: "API_URL",
      defaultValue: "http://localhost:3001",
      scope: "web",
      comment: "Upstream API server URL for Bun dev proxy",
    });
    ctx.addEnvVar({
      key: "WEB_PORT",
      defaultValue: "3000",
      scope: "web",
      comment: "Port for the Bun web dev server",
    });
  }

  ctx.writeFile("apps/web/index.html", buildIndexHtml(ctx.config.projectName));
  ctx.writeFile("apps/web/src/lib/query-client.ts", buildQueryClientFile());
  ctx.writeFile("apps/web/src/lib/queries.ts", buildQueriesFile());
  ctx.writeFile("apps/web/src/env.ts", buildWebEnvFile(ctx));
}
